import { execSync } from "child_process";

type ArtifactSpec = {
  paths?: string[];
  when?: "on_success" | "on_failure" | "always";
  expire_in?: string;
};

/**
 * V5.1 runner path:
 * - run short-lived Kubernetes Job via kubectl
 * - stream logs back
 * - optionally archive declared artifact paths from /repo
 */
export async function runK8sJobInline(params: {
  tenantId: string;
  name: string;
  image: string;
  command: string;
  timeoutMinutes: number;
  env: Record<string,string>;
  artifacts?: ArtifactSpec[];
  cache?: { key: string; paths: string[]; policy?: "pull-push" | "pull" | "push"; archiveBase64?: string | null } | null;
}) {
  const ns = process.env.PRF_K8S_NAMESPACE_PREFIX
    ? `${process.env.PRF_K8S_NAMESPACE_PREFIX}-${params.tenantId}`
    : (process.env.PRF_K8S_NAMESPACE ?? "default");
  const envArgs = Object.entries(params.env ?? {}).map(([k,v]) => `--env=${k}=${shell(v)}`).join(" ");

  const createCmd = `kubectl -n ${ns} create job ${params.name} --image=${params.image} ${envArgs} -- /bin/sh -lc ${shell(params.command)}`;
  const waitCmd = `kubectl -n ${ns} wait --for=condition=complete job/${params.name} --timeout=${params.timeoutMinutes}m`;
  const logsCmd = `kubectl -n ${ns} logs job/${params.name} --all-containers=true`;

  let ok = false;
  let error = "";
  let logs = "";

  try {
    execSync(`kubectl -n ${ns} delete job ${params.name} --ignore-not-found=true`, { stdio: ["ignore","pipe","pipe"] });
    execSync(createCmd, { stdio: ["ignore","pipe","pipe"] });
    if (typeof params.cache?.archiveBase64 === "string" && params.cache.archiveBase64.length > 0) {
      try {
        const cacheArchive = Buffer.from(params.cache.archiveBase64, "base64");
        injectCacheArchive(ns, params.name, cacheArchive);
        logs += `\n[prf] cache restore injected: ${cacheArchive.length} bytes\n`;
      } catch (e: any) {
        logs += `\n[prf] cache restore inject failed: ${String(e?.message ?? e)}\n`;
      }
    }
    execSync(waitCmd, { stdio: ["ignore","pipe","pipe"] });
    ok = true;
  } catch (e: any) {
    const out = (e.stdout?.toString?.() ?? "") + "\n" + (e.stderr?.toString?.() ?? "");
    error = /timed out|deadline/i.test(out) ? "k8s_job_timeout" : "k8s_job_failed";
    logs = out;
  }

  try {
    const jobLogs = execSync(logsCmd, { stdio: ["ignore","pipe","pipe"] }).toString("utf-8");
    logs = logs ? `${logs}\n${jobLogs}` : jobLogs;
  } catch {
    // best effort; keep previous logs
  }

  let artifactsArchiveBase64: string | undefined;
  let artifactsFilename: string | undefined;
  try {
    const patterns = Array.from(new Set((params.artifacts ?? []).flatMap(a => a.paths ?? []).filter(Boolean)));
    if (patterns.length) {
      const pod = execSync(
        `kubectl -n ${ns} get pods -l job-name=${params.name} -o jsonpath='{.items[0].metadata.name}'`,
        { stdio: ["ignore","pipe","pipe"] }
      ).toString("utf-8").trim().replace(/^'+|'+$/g, "");
      if (pod) {
        const matches = resolveArtifactMatches(ns, pod, patterns);
        if (matches.length) {
          const archive = archiveArtifacts(ns, pod, matches);
          const maxBytes = Number(process.env.PRF_RUNNER_ARTIFACT_MAX_BYTES ?? 25 * 1024 * 1024);
          if (archive.length <= maxBytes) {
            artifactsArchiveBase64 = archive.toString("base64");
            artifactsFilename = `job-${params.name}-artifacts.tar.gz`;
          } else {
            logs += `\n[prf] artifacts archive skipped: ${archive.length} bytes exceeds max ${maxBytes}\n`;
          }
        }
      }
    }
  } catch (e: any) {
    logs += `\n[prf] artifacts collection failed: ${String(e?.message ?? e)}\n`;
  }

  let cacheArchiveBase64: string | undefined;
  try {
    const cachePaths = Array.from(new Set((params.cache?.paths ?? []).filter(Boolean)));
    if (cachePaths.length) {
      const pod = execSync(
        `kubectl -n ${ns} get pods -l job-name=${params.name} -o jsonpath='{.items[0].metadata.name}'`,
        { stdio: ["ignore","pipe","pipe"] }
      ).toString("utf-8").trim().replace(/^'+|'+$/g, "");
      if (pod) {
        const matches = resolveArtifactMatches(ns, pod, cachePaths);
        if (matches.length) {
          const archive = archiveArtifacts(ns, pod, matches);
          const maxBytes = Number(process.env.PRF_RUNNER_CACHE_MAX_BYTES ?? 50 * 1024 * 1024);
          if (archive.length <= maxBytes) {
            cacheArchiveBase64 = archive.toString("base64");
          } else {
            logs += `\n[prf] cache archive skipped: ${archive.length} bytes exceeds max ${maxBytes}\n`;
          }
        }
      }
    }
  } catch (e: any) {
    logs += `\n[prf] cache collection failed: ${String(e?.message ?? e)}\n`;
  }

  return {
    ok,
    error: ok ? undefined : error,
    logs,
    artifactsArchiveBase64,
    artifactsFilename,
    cacheArchiveBase64
  };
}

function resolveArtifactMatches(ns: string, pod: string, patterns: string[]) {
  const out = new Set<string>();
  for (const p of patterns) {
    if (!isSafePattern(p)) continue;
    const script = `cd /repo && for f in ${p}; do [ -e "$f" ] && printf "%s\\n" "$f"; done`;
    const cmd = `kubectl -n ${ns} exec ${pod} -- sh -lc ${shell(script)}`;
    try {
      const listed = execSync(cmd, { stdio: ["ignore","pipe","pipe"] }).toString("utf-8");
      for (const line of listed.split("\n").map(s => s.trim()).filter(Boolean)) {
        if (!line.startsWith("../") && !line.startsWith("/")) out.add(line);
      }
    } catch {
      // ignore unmatched pattern
    }
  }
  return Array.from(out);
}

function archiveArtifacts(ns: string, pod: string, files: string[]) {
  const args = files.map(f => shell(f)).join(" ");
  const script = `cd /repo && tar -czf - ${args}`;
  const cmd = `kubectl -n ${ns} exec ${pod} -- sh -lc ${shell(script)}`;
  return execSync(cmd, { stdio: ["ignore","pipe","pipe"] });
}

function injectCacheArchive(ns: string, jobName: string, archive: Buffer) {
  const pod = waitForPodName(ns, jobName);
  const cmd = `kubectl -n ${ns} exec -i ${pod} -- sh -lc ${shell("cat >/tmp/prf-cache.tgz")}`;
  execSync(cmd, { input: archive, stdio: ["pipe", "pipe", "pipe"] });
}

function waitForPodName(ns: string, jobName: string, attempts = 30, sleepMs = 250) {
  for (let i = 0; i < attempts; i++) {
    try {
      const pod = execSync(
        `kubectl -n ${ns} get pods -l job-name=${jobName} -o jsonpath='{.items[0].metadata.name}'`,
        { stdio: ["ignore","pipe","pipe"] }
      ).toString("utf-8").trim().replace(/^'+|'+$/g, "");
      if (pod) return pod;
    } catch {
      // retry
    }
    sleep(sleepMs);
  }
  throw new Error("pod_not_ready_for_cache_restore");
}

function sleep(ms: number) {
  const cmd = `sleep ${Math.max(0.05, ms / 1000)}`;
  execSync(cmd, { stdio: ["ignore", "pipe", "pipe"] });
}

function isSafePattern(v: string) {
  return /^[A-Za-z0-9._\-/*]+$/.test(v);
}

function shell(s: string) {
  // basic single-quote escaping
  return "'" + String(s).replace(/'/g, "'\\''") + "'";
}
