import pino from "pino";
import { Worker, Queue } from "bullmq";
import Redis from "ioredis";
import fetch from "node-fetch";
import { withTenantSemaphore } from "./semaphore.js";

const log = pino({ transport: { target: "pino-pretty" } });

const redisUrl = process.env.PRF_REDIS_URL ?? "redis://localhost:6379";
const connection = new Redis(redisUrl, { maxRetriesPerRequest: null });

const ORCH = process.env.PRF_ORCH ?? "http://orchestrator:8080";
const VCS = process.env.PRF_VCS ?? "http://vcs-adapter:8082";
const EXEC = process.env.PRF_EXECUTOR ?? "http://executor-adapter:8083";

const TENANT_CONCURRENCY = Number(process.env.PRF_TENANT_CONCURRENCY ?? 3);

const qPlan = new Queue("prf-runs-plan", { connection });
const qExec = new Queue("prf-runs-execute", { connection });
const qVcs  = new Queue("prf-runs-vcs", { connection });

async function jget(url: string, headers: any) {
  const r = await fetch(url, { headers });
  const t = await r.text();
  if (!r.ok) throw new Error(t);
  return JSON.parse(t);
}
async function jpost(url: string, body: any, headers: any) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type":"application/json", ...headers }, body: JSON.stringify(body) });
  const t = await r.text();
  if (!r.ok) throw new Error(t);
  return JSON.parse(t);
}
const th = (tenantId: string) => ({ "x-tenant-id": tenantId });

// PLAN
new Worker("prf-runs-plan", async (job) => {
  const { runId, tenantId } = job.data as any;
  return withTenantSemaphore(connection, tenantId, TENANT_CONCURRENCY, async () => {
    const plan = await jget(`${ORCH}/v1/runs/${runId}/plan`, th(tenantId));
    const cap = plan.capability;
    await jpost(`${VCS}/v1/repo-write`, plan.repoWriteInput, { ...th(tenantId), "authorization": `Bearer ${cap}` });
    await qExec.add("execute", { runId, tenantId, plan }, { priority: 2 });
    return { ok: true };
  });
}, { connection, concurrency: 10 });

// EXEC
new Worker("prf-runs-execute", async (job) => {
  const { runId, tenantId, plan } = job.data as any;
  return withTenantSemaphore(connection, tenantId, TENANT_CONCURRENCY, async () => {
    const cap = plan.capability;
    const execOut = await jpost(`${EXEC}/v1/run-graph`, plan.runGraphInput, { ...th(tenantId), "authorization": `Bearer ${cap}` });
    if (!execOut.ok) {
      await jpost(`${ORCH}/v1/runs/${runId}/fail`, { lastError: execOut.error ?? "executor_failed" }, th(tenantId));
      throw new Error(execOut.error ?? "executor_failed");
    }
    await qVcs.add("vcs", { runId, tenantId, plan }, { priority: 1 });
    return { ok: true };
  });
}, { connection, concurrency: 10 });

// VCS
new Worker("prf-runs-vcs", async (job) => {
  const { runId, tenantId, plan } = job.data as any;
  return withTenantSemaphore(connection, tenantId, TENANT_CONCURRENCY, async () => {
    const cap = plan.capability;
    const pr = await jpost(`${VCS}/v1/open-pr`, plan.openPrInput, { ...th(tenantId), "authorization": `Bearer ${cap}` });
    const prUrl = pr.url ?? pr.webUrl ?? pr.html_url;

    const commentBody = [
      "### PR Factory Evidence",
      "",
      `Run: ${runId}`,
      "",
      "#### Targets",
      `- ${plan.runGraphInput.targets.join(", ")}`,
      "",
      "- If SDK targets run, see `.agent/generated/sdk/api-changes.md` in the branch for API summary.",
      "- If Frontend targets run, see `.agent/generated/frontend/*` in the branch for bundle check notes.",
      ""
    ].join("\n");

    await jpost(`${VCS}/v1/comment-pr`, { ...plan.openPrInput, body: commentBody }, { ...th(tenantId), "authorization": `Bearer ${cap}` });
    await jpost(`${ORCH}/v1/runs/${runId}/complete`, { prUrl }, th(tenantId));
    return { ok: true, prUrl };
  });
}, { connection, concurrency: 10 });

// Back-compat
new Worker("prf-runs", async (job) => {
  const { runId, tenantId } = job.data as any;
  await qPlan.add("plan", { runId, tenantId }, { priority: 3 });
  return { ok: true, routed: true };
}, { connection, concurrency: 5 });

log.info({ redisUrl, TENANT_CONCURRENCY }, "worker online (plan/execute/vcs)");
