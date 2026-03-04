import express from "express";
import type { NextFunction, Request, Response } from "express";
import pino from "pino";
import crypto from "crypto";
import fetch from "node-fetch";
import { runGraphK8s } from "./backends/k8s.js";
import { runGraphDagger } from "./backends/dagger.js";
import { sign } from "./events.js";
import { runGitlabJob } from "./gitlab_job.js";

const log = pino({ transport: { target: "pino-pretty" } });
const app = express();
app.use(express.json({ limit: process.env.PRF_HTTP_BODY_LIMIT ?? "64mb" }));
app.use((req: Request, res: Response, next: NextFunction) => { const tid = req.header("x-tenant-id"); if (!tid) return res.status(401).json({ ok:false, error:"missing_tenant" }); (req as any).tenantId = tid; next(); });


const BACKEND = (process.env.PRF_EXEC_BACKEND ?? "stub").toLowerCase();
const POLICY = process.env.PRF_POLICY ?? "http://localhost:8081";
const EVENT_SECRET = process.env.PRF_EVENT_SECRET ?? "dev-event-secret-change-me";

app.get("/healthz", (_: Request, res: Response) => res.json({ ok: true, backend: BACKEND }));

async function emitExecutorFinished(evt: any) {
  const body = JSON.stringify(evt);
  const sig = sign(EVENT_SECRET, body);
  await fetch(POLICY + "/v1/events/executor-finished", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-prf-signature": sig },
    body
  }).catch(() => {});
}

app.post("/v1/executor/run-graph", async (req: Request, res: Response) => {
  const input = req.body ?? {};
  const start = Date.now();
  try {
    let out: any;
    if (BACKEND === "k8s") out = await runGraphK8s(input);
    else if (BACKEND === "dagger") out = await runGraphDagger(input);
    else {
      const runHash = crypto.createHash("sha256").update(JSON.stringify(input)).digest("hex");
      out = { ok: true, backend: "stub", runHash, targets: input.targets ?? [], artifacts: [{ name: "logs", sha256: runHash.slice(0,32) }], exitCode: 0 };
    }

    const durationSeconds = Math.round((Date.now() - start) / 1000);
    const response = { ...out, durationSeconds };

    // exact accounting event (signed) if runId provided
    if (input.runId) {
      await emitExecutorFinished({ runId: input.runId, durationSeconds, backend: response.backend, runHash: response.runHash });
    }

    return res.json(response);
  } catch (e: any) {
    log.error(e, "run-graph failed");
    res.status(500).json({ ok: false, error: e?.message ?? String(e), durationSeconds: Math.round((Date.now() - start) / 1000) });
  }
});

const port = Number(process.env.PORT ?? 8082);


// V5: GitLab Runner replacement endpoint
app.post("/v1/run-gitlab-job", async (req: Request, res: Response) => {
  const tenantId = req.header("x-tenant-id");
  if (!tenantId) return res.status(401).json({ ok:false, error:"missing_tenant" });

  const { jobId, gitlabUrl, jobToken, dependencyJobIds, repoUrl, ref, image, script, env, services, retry, artifacts, cache, timeoutMinutes } = req.body ?? {};
  if (!repoUrl || !Array.isArray(script)) return res.status(400).json({ ok:false, error:"invalid_payload" });

  // Map to a single command: clone + checkout + run script lines
  const joined = script.map((s: string) => s.replace(/\n/g, " ")).join(" && ");
  const cmd = [
    "set -euo pipefail",
    "echo 'PRF GitLab job start'",
    "(command -v git >/dev/null 2>&1 || (apk add --no-cache git >/dev/null 2>&1 || (apt-get update -y && apt-get install -y git) || true))",
    "(command -v curl >/dev/null 2>&1 || (apk add --no-cache curl >/dev/null 2>&1 || (apt-get update -y && apt-get install -y curl) || true))",
    "(command -v tar >/dev/null 2>&1 || (apk add --no-cache tar >/dev/null 2>&1 || (apt-get update -y && apt-get install -y tar) || true))",
    "git clone " + JSON.stringify(repoUrl) + " repo",
    "cd repo",
    "git checkout " + JSON.stringify(ref),
    "for _i in $(seq 1 25); do [ -f /tmp/prf-cache.tgz ] && break; sleep 0.2; done",
    "if [ -f /tmp/prf-cache.tgz ]; then echo \"[prf] restoring cache\"; tar -xzf /tmp/prf-cache.tgz -C . || echo \"[prf] cache restore failed\"; fi",
    ...(Array.isArray(dependencyJobIds) && dependencyJobIds.length && typeof gitlabUrl === "string" && typeof jobToken === "string"
      ? [
          `for dep in ${dependencyJobIds.map((n: any) => Number(n)).filter((n: number) => Number.isFinite(n)).join(" ")}; do ` +
          `echo "[prf] downloading dependency artifacts from job $dep"; ` +
          `if [ -z "$PRF_GITLAB_JOB_TOKEN" ] || [ -z "$PRF_GITLAB_URL" ]; then echo "[prf] missing GitLab artifact auth env"; break; fi; ` +
          `curl -fsSL -H "JOB-TOKEN: $PRF_GITLAB_JOB_TOKEN" "$PRF_GITLAB_URL/api/v4/jobs/$dep/artifacts" -o "/tmp/prf-dep-$dep.tgz" || true; ` +
          `if [ -s "/tmp/prf-dep-$dep.tgz" ]; then tar -xzf "/tmp/prf-dep-$dep.tgz" -C . || true; fi; ` +
          `done`
        ]
      : []),
    joined || "echo 'no script'",
    "echo 'PRF GitLab job end'"
  ].join("\n");

  const jobEnv = {
    ...(env ?? {}),
    ...(typeof gitlabUrl === "string" ? { PRF_GITLAB_URL: gitlabUrl.replace(/\/$/, "") } : {}),
    ...(typeof jobToken === "string" ? { PRF_GITLAB_JOB_TOKEN: jobToken } : {})
  };

  // Use existing backend to run a k8s job (profile auto)
  try {
    const out = await runGitlabJob({
      tenantId,
      jobId,
      image: image ?? null,
      command: cmd,
      timeoutMinutes: timeoutMinutes ?? 60,
      env: jobEnv,
      services: services ?? [],
      retry: retry ?? null,
      artifacts: artifacts ?? [],
      cache: cache ?? null
    });
    res.json(out);
  } catch (e:any) {
    res.status(500).json({ ok:false, error:String(e) });
  }
});

app.listen(port, () => log.info({ port }, "executor-adapter listening"));
