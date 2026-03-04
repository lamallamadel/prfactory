import k8s from "@kubernetes/client-node";
import crypto from "crypto";

export type RunGraphInput = {
  repo: string;
  ref: string; // branch or sha
  profile: string; // auto|node|python|go|java
  targets: string[];
  timeoutMinutes?: number;
};

function sleep(ms: number) { return new Promise(r => setTimeout(r, ms)); }

function repoHttps(provider: "github" | "gitlab", repo: string) {
  if (provider === "gitlab") {
    const base = process.env.PRF_GITLAB_BASE_URL ?? "https://gitlab.com";
    return `${base}/${repo}.git`;
  }
  return `https://github.com/${repo}.git`;
}

function providerFromRepoHint(repo: string): "github" | "gitlab" {
  // V2.2 heuristic; in production pass provider explicitly
  return (process.env.PRF_DEFAULT_PROVIDER === "gitlab") ? "gitlab" : "github";
}

function commandFor(profile: string, targets: string[]): string {
  // Minimal profile command map (V2.2)
  const t = new Set(targets);

  if (profile === "node") {
    const install = `corepack enable && (pnpm i || npm ci || npm i)`;
    const build = t.has("build") ? `(pnpm -s build || npm -s run build || true)` : `true`;
    const lint = t.has("lint") ? `(pnpm -s lint || npm -s run lint || true)` : `true`;
    const fmt = t.has("format") ? `(pnpm -s format || npm -s run format || true)` : `true`;
    const unit = t.has("unit") ? `(pnpm -s test || npm -s test || true)` : `true`;
const docs = t.has("docs") ? `(pnpm -s docs || npm -s run docs || true)` : `true`;
const sdk = t.has("sdk_dryrun") ? `((pnpm -s pack || npm pack --silent) || true)` : `true`;
const bundle = t.has("bundle_check") ? `(node scripts/prf-bundle-check.js || true)` : `true`;
return `${install} && ${build} && ${lint} && ${fmt} && ${unit} && ${docs} && ${sdk} && ${bundle}`;
  }

  if (profile === "python") {
    const install = `(python -m pip install -U pip && (pip install -r requirements.txt || true))`;
    const lint = t.has("lint") ? `(ruff check . || true)` : `true`;
    const fmt = t.has("format") ? `(ruff format . || true)` : `true`;
    const unit = t.has("unit") ? `(pytest -q || true)` : `true`;
const docs = t.has("docs") ? `(mkdocs build || true)` : `true`;
const build = t.has("build") ? `python -m compileall .` : `true`;
const sdk = t.has("sdk_dryrun") ? `((python -m pip install -U build >/dev/null 2>&1 || true) && (python -m build || true))` : `true`;
return `${install} && ${build} && ${lint} && ${fmt} && ${unit} && ${docs} && ${sdk}`;
  }

  if (profile === "go") {
    const fmt = t.has("format") ? `gofmt -w .` : `true`;
    const lint = t.has("lint") ? `(golangci-lint run || true)` : `true`;
    const unit = t.has("unit") ? `go test ./...` : `true`;
    const build = t.has("build") ? `go build ./...` : `true`;
    return `${fmt} && ${lint} && ${build} && ${unit}`;
  }

  if (profile === "java") {
    const cmd = `if [ -f mvnw ]; then chmod +x mvnw; fi`;
    const mvn = `./mvnw -q -DskipTests=false test || mvn -q test || true`;
    const gradle = `./gradlew test --no-daemon || gradle test --no-daemon || true`;
const unit = t.has("unit") ? `(${cmd} && (${mvn} || ${gradle}))` : `true`;
const build = t.has("build") ? `(${cmd} && (./mvnw -q -DskipTests package || mvn -q -DskipTests package || ./gradlew build --no-daemon || gradle build --no-daemon || true))` : `true`;
const sdk = t.has("sdk_dryrun") ? `(${cmd} && (./mvnw -q -DskipTests package || mvn -q -DskipTests package || ./gradlew assemble --no-daemon || gradle assemble --no-daemon || true))` : `true`;
return `${build} && ${unit} && ${sdk}`;
  }

  // auto: best-effort detect
  return `if [ -f package.json ]; then ${commandFor("node", targets)}; elif [ -f requirements.txt ] || [ -f pyproject.toml ]; then ${commandFor("python", targets)}; elif [ -f go.mod ]; then ${commandFor("go", targets)}; elif [ -f pom.xml ] || [ -f build.gradle ] || [ -f build.gradle.kts ]; then ${commandFor("java", targets)}; else echo "Unknown project type"; fi`;
}

export async function runGraphK8s(input: RunGraphInput) {
  /**
   * V2.2 K8s backend (functional MVP):
   * - Creates Kubernetes Job
   * - initContainer clones repo to /work (using PAT env)
   * - main container runs profile commands
   * - optional cache PVC mounted at /cache
   * - waits for job completion and returns logs
   *
   * Environment:
   * - PRF_K8S_NAMESPACE
   * - PRF_EXEC_IMAGE_* images
   * - PRF_K8S_CACHE_PVC (optional)
   * - PRF_GITHUB_TOKEN / PRF_GITLAB_TOKEN available to the job via env (dev); in prod use Secret.
   */
  const kc = new k8s.KubeConfig();
  kc.loadFromDefault();
  const batch = kc.makeApiClient(k8s.BatchV1Api);
  const core = kc.makeApiClient(k8s.CoreV1Api);

  const ns = process.env.PRF_K8S_NAMESPACE ?? "default";
  const jobName = "prf-" + crypto.randomBytes(6).toString("hex");
  const runHash = crypto.createHash("sha256").update(JSON.stringify(input)).digest("hex");

  const provider = providerFromRepoHint(input.repo);
  const repoUrl = repoHttps(provider, input.repo);
  const tokenEnv = provider === "gitlab" ? "PRF_GITLAB_TOKEN" : "PRF_GITHUB_TOKEN";
  const oidcMode = (process.env.PRF_K8S_OIDC_MODE ?? "false").toLowerCase() === "true";
  const tokenSecret = process.env.PRF_K8S_TOKEN_SECRET;
  const envFrom = tokenSecret ? [{ secretRef: { name: tokenSecret } }] : undefined;

  const cachePvc = process.env.PRF_K8S_CACHE_PVC;
  const volumes: any[] = [{ name: "work", emptyDir: {} }];
  const volumeMounts: any[] = [{ name: "work", mountPath: "/work" }];
  if (cachePvc) {
    volumes.push({ name: "cache", persistentVolumeClaim: { claimName: cachePvc } });
    volumeMounts.push({ name: "cache", mountPath: "/cache" });
  }

  const initCmd = [
    "sh","-lc",
    `set -e; apk add --no-cache git ca-certificates >/dev/null; ` +
    `mkdir -p /work && cd /work; ` +
    (oidcMode
      ? `git clone ${repoUrl} repo; `
      : (`if [ -z "$${tokenEnv}" ]; then echo "Missing ${tokenEnv}"; exit 2; fi; ` +
        (provider === "gitlab"
          ? `git clone https://oauth2:$${tokenEnv}@${repoUrl.replace("https://","")} repo; `
          : `git clone https://x-access-token:$${tokenEnv}@${repoUrl.replace("https://","")} repo; `))) +
    `cd repo; git fetch --all --tags; git checkout ${input.ref};`
  ].join(" ");

  const profile = input.profile ?? "auto";
  const mainCmd = commandFor(profile, input.targets ?? []);
  // cache envs

  const env: any[] = [
    { name: "CI", value: "true" },
    { name: "PRF_GITHUB_TOKEN", value: process.env.PRF_GITHUB_TOKEN ?? "" },
    { name: "PRF_GITLAB_TOKEN", value: process.env.PRF_GITLAB_TOKEN ?? "" },
  ];
  if (cachePvc) {
    env.push(
      { name: "NPM_CONFIG_CACHE", value: "/cache/npm" },
      { name: "PIP_CACHE_DIR", value: "/cache/pip" },
      { name: "GOMODCACHE", value: "/cache/gomod" },
      { name: "GOCACHE", value: "/cache/gocache" },
      { name: "MAVEN_OPTS", value: "-Dmaven.repo.local=/cache/m2" }
    );
  }

  const imageMap: Record<string, string> = {
    node: process.env.PRF_NODE_IMAGE ?? "node:20-alpine",
    python: process.env.PRF_PY_IMAGE ?? "python:3.12-alpine",
    go: process.env.PRF_GO_IMAGE ?? "golang:1.22-alpine",
    java: process.env.PRF_JAVA_IMAGE ?? "eclipse-temurin:21-jdk-alpine",
    auto: process.env.PRF_BASE_IMAGE ?? "alpine:3.20"
  };
  const image = imageMap[profile] ?? imageMap.auto;

  const manifest: k8s.V1Job = {
    metadata: { name: jobName, namespace: ns, labels: { "prf/runHash": runHash } },
    spec: {
      backoffLimit: 0,
      template: {
        metadata: { labels: { "job-name": jobName } },
        spec: {
          restartPolicy: "Never",
          volumes,
          initContainers: [
            {
              name: "clone",
              image: "alpine:3.20",
              command: ["sh","-lc", initCmd],
              env,
              envFrom: envFrom as any,
              volumeMounts
            }
          ],
          containers: [
            {
              name: "runner",
              image,
              command: ["sh","-lc", `set -e; cd /work/repo; ${mainCmd}`],
              env,
              envFrom: envFrom as any,
              volumeMounts
            }
          ]
        }
      }
    }
  };

  await batch.createNamespacedJob(ns, manifest);

  const timeoutMs = (input.timeoutMinutes ?? 60) * 60_000;
  const start = Date.now();
  let succeeded = false;
  let failed = false;

  while (Date.now() - start < timeoutMs) {
    const job = (await batch.readNamespacedJob(jobName, ns)).body;
    const s = job.status;
    if ((s?.succeeded ?? 0) > 0) { succeeded = true; break; }
    if ((s?.failed ?? 0) > 0) { failed = true; break; }
    await sleep(2000);
  }

  let logs = "";
  try {
    const pods = (await core.listNamespacedPod(ns, undefined, undefined, undefined, undefined, `job-name=${jobName}`)).body.items;
    if (pods.length) {
      const podName = pods[0].metadata?.name!;
      logs = String((await core.readNamespacedPodLog(podName, ns, "runner")).body);
    }
  } catch {
    // ignore
  }

  const exitCode = failed ? 1 : (succeeded ? 0 : 2);
  return {
    ok: exitCode === 0,
    backend: "k8s",
    jobName,
    runHash,
    exitCode,
    logs,
    artifacts: [{ name: "logs", sha256: crypto.createHash("sha256").update(logs).digest("hex") }]
  };
}
