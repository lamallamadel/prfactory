import express from "express";
import pino from "pino";
import crypto from "crypto";
import fetch from "node-fetch";
import { runGraphK8s } from "./backends/k8s.js";
import { runGraphDagger } from "./backends/dagger.js";
import { sign } from "./events.js";

const log = pino({ transport: { target: "pino-pretty" } });
const app = express();
app.use(express.json({ limit: "2mb" }));
app.use((req: any, res, next) => { const tid = req.header('x-tenant-id'); if (!tid) return res.status(401).json({ ok:false, error:'missing_tenant' }); (req as any).tenantId = tid; next(); });


const BACKEND = (process.env.PRF_EXEC_BACKEND ?? "stub").toLowerCase();
const POLICY = process.env.PRF_POLICY ?? "http://localhost:8081";
const EVENT_SECRET = process.env.PRF_EVENT_SECRET ?? "dev-event-secret-change-me";

app.get("/healthz", (_, res) => res.json({ ok: true, backend: BACKEND }));

async function emitExecutorFinished(evt: any) {
  const body = JSON.stringify(evt);
  const sig = sign(EVENT_SECRET, body);
  await fetch(POLICY + "/v1/events/executor-finished", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-prf-signature": sig },
    body
  }).catch(() => {});
}

app.post("/v1/executor/run-graph", async (req, res) => {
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
app.post("/v1/run-gitlab-job", async (req: any, res) => {
  const tenantId = req.header("x-tenant-id");
  if (!tenantId) return res.status(401).json({ ok:false, error:"missing_tenant" });

  const { jobId, repoUrl, ref, image, script, env, timeoutMinutes } = req.body ?? {};
  if (!repoUrl || !Array.isArray(script)) return res.status(400).json({ ok:false, error:"invalid_payload" });

  // Map to a single command: clone + checkout + run script lines
  const joined = script.map((s: string) => s.replace(/\n/g, " ")).join(" && ");
  const cmd = [
    "set -euo pipefail",
    "echo 'PRF GitLab job start'",
    "(command -v git >/dev/null 2>&1 || (apk add --no-cache git >/dev/null 2>&1 || (apt-get update -y && apt-get install -y git) || true))",
    "git clone " + JSON.stringify(repoUrl) + " repo",
    "cd repo",
    "git checkout " + JSON.stringify(ref),
    joined || "echo 'no script'",
    "echo 'PRF GitLab job end'"
  ].join("\n");

  // Use existing backend to run a k8s job (profile auto)
  try {
    const out = await backend.runGitlabJob({ tenantId, jobId, image: image ?? null, command: cmd, timeoutMinutes: timeoutMinutes ?? 60, env: env ?? {} });
    res.json(out);
  } catch (e:any) {
    res.status(500).json({ ok:false, error:String(e) });
  }
});

app.listen(port, () => log.info({ port }, "executor-adapter listening"));
