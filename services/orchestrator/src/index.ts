import express from "express";
import pino from "pino";
import crypto from "crypto";
import fetch from "node-fetch";
import { Queue } from "bullmq";
import Redis from "ioredis";
import pg from "pg";
import { IntentRecord, RunRecord } from "@prf/contracts";
import { generatePatch } from "./patch-generator.js";
import { prBodyTemplate } from "./pr-template.js";
import { dbEnabled, getPool, migrate } from "./db.js";
import { computeKpis, pocReportMarkdown, pocReportCsvRows } from "./analytics.js";

const log = pino({ transport: { target: "pino-pretty" } });
const app = express();
app.use(express.json({ limit: "8mb" }));

// V4.1: tenant partitioning via header
app.use((req: any, res, next) => {
  const tid = req.header("x-tenant-id");
  if (!tid) return res.status(401).json({ ok: false, error: "missing_tenant" });
  req.tenantId = tid;
  next();
});

const POLICY = process.env.PRF_POLICY ?? "http://localhost:8081";
const redisUrl = process.env.PRF_REDIS_URL ?? "redis://localhost:6379";
const connection = new Redis(redisUrl, { maxRetriesPerRequest: null });
const runQueue = new Queue("prf-runs-plan", { connection });

let pool: pg.Pool | null = null;
let policyPool: pg.Pool | null = null;

const memIntents = new Map<string, IntentRecord & { tenantId: string }>();
const memRuns = new Map<string, any>();

function now() { return new Date().toISOString(); }

app.get("/healthz", async (_req, res) => res.json({ ok: true, db: dbEnabled() }));

async function saveIntent(tenantId: string, intent: IntentRecord) {
  if (!dbEnabled()) { memIntents.set(intent.id, { ...(intent as any), tenantId }); return; }
  await pool!.query(
    "insert into intents(tenant_id,id,repo,ref,zone_id,spec,created_at) values($1,$2,$3,$4,$5,$6,$7)",
    [tenantId, intent.id, intent.repo, intent.ref, intent.zoneId, intent.spec, intent.createdAt]
  );
}

async function listIntents(tenantId: string, repo?: string) {
  if (!dbEnabled()) {
    return Array.from(memIntents.values()).filter(i => i.tenantId === tenantId && (!repo || i.repo === repo));
  }
  const q = repo
    ? await pool!.query("select * from intents where tenant_id=$1 and repo=$2 order by created_at desc", [tenantId, repo])
    : await pool!.query("select * from intents where tenant_id=$1 order by created_at desc", [tenantId]);
  return q.rows.map((r: any) => ({ id: r.id, repo: r.repo, ref: r.ref, zoneId: r.zone_id, spec: r.spec, createdAt: r.created_at } as IntentRecord));
}

async function getIntent(tenantId: string, id: string) {
  if (!dbEnabled()) {
    const i = memIntents.get(id);
    if (!i || i.tenantId !== tenantId) return null;
    const { tenantId: _t, ...rest } = i as any;
    return rest as IntentRecord;
  }
  const q = await pool!.query("select * from intents where tenant_id=$1 and id=$2", [tenantId, id]);
  const r = q.rows[0];
  if (!r) return null;
  return { id: r.id, repo: r.repo, ref: r.ref, zoneId: r.zone_id, spec: r.spec, createdAt: r.created_at } as IntentRecord;
}

async function saveRun(tenantId: string, run: any) {
  if (!dbEnabled()) { memRuns.set(run.id, { ...run, tenantId }); return; }
  await pool!.query(
    "insert into runs(tenant_id,id,intent_id,status,pr_url,last_error,capability,attempts,created_at,updated_at,template_kind) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) " +
    "on conflict(id) do update set status=excluded.status, pr_url=excluded.pr_url, last_error=excluded.last_error, capability=excluded.capability, attempts=excluded.attempts, updated_at=excluded.updated_at, template_kind=excluded.template_kind",
    [tenantId, run.id, run.intentId, run.status, run.prUrl ?? null, run.lastError ?? null, run.capability ?? null, run.attempts ?? 0, run.createdAt, run.updatedAt, run.templateKind ?? null]
  );
}

async function getRun(tenantId: string, id: string) {
  if (!dbEnabled()) {
    const r = memRuns.get(id);
    if (!r || r.tenantId !== tenantId) return null;
    const { tenantId: _t, ...rest } = r;
    return rest;
  }
  const q = await pool!.query("select * from runs where tenant_id=$1 and id=$2", [tenantId, id]);
  const r = q.rows[0];
  if (!r) return null;
  return {
    id: r.id, intentId: r.intent_id, status: r.status, prUrl: r.pr_url ?? undefined,
    lastError: r.last_error ?? undefined, createdAt: r.created_at, updatedAt: r.updated_at,
    capability: r.capability ?? undefined, attempts: r.attempts ?? 0, templateKind: r.template_kind ?? undefined
  };
}

async function listRuns(tenantId: string) {
  if (!dbEnabled()) {
    return Array.from(memRuns.values()).filter(r => r.tenantId === tenantId).map(r => {
      const { tenantId: _t, ...rest } = r;
      return rest;
    });
  }
  const q = await pool!.query("select * from runs where tenant_id=$1 order by created_at desc", [tenantId]);
  return q.rows.map((r: any) => ({
    id: r.id, intentId: r.intent_id, status: r.status, prUrl: r.pr_url ?? undefined,
    lastError: r.last_error ?? undefined, createdAt: r.created_at, updatedAt: r.updated_at,
    capability: r.capability ?? undefined, attempts: r.attempts ?? 0, templateKind: r.template_kind ?? undefined
  }));
}

async function registerRunWithPolicy(runId: string, zoneId: string, tenantId: string) {
  await fetch(POLICY + "/v1/runs/register", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-tenant-id": tenantId },
    body: JSON.stringify({ runId, zoneId })
  });
}

async function mintCapability(runId: string, repo: string, zoneId: string, tenantId: string) {
  const r = await fetch(POLICY + "/v1/capabilities/mint", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-tenant-id": tenantId },
    body: JSON.stringify({ runId, repo, zoneId })
  });
  const out = await r.json();
  if (!r.ok || !out.ok) throw new Error("capability mint failed");
  return out.token as string;
}

app.post("/v1/intents", async (req: any, res) => {
  const tenantId = req.tenantId as string;
  const id = "INT_" + crypto.randomUUID();
  const createdAt = now();
  const { repo, ref, zoneId, spec } = req.body ?? {};
  const intent: IntentRecord = { id, repo, ref, zoneId, spec, createdAt };
  await saveIntent(tenantId, intent);
  res.status(201).json(intent);
});

app.get("/v1/intents", async (req: any, res) => {
  const tenantId = req.tenantId as string;
  const repo = req.query.repo as string | undefined;
  res.json({ intents: await listIntents(tenantId, repo) });
});

app.post("/v1/runs", async (req: any, res) => {
  const tenantId = req.tenantId as string;
  const { intentId } = req.body ?? {};
  const intent = await getIntent(tenantId, intentId);
  if (!intent) return res.status(404).json({ error: "Unknown intentId" });

  const id = "RUN_" + crypto.randomUUID();
  const createdAt = now();
  const templateKind = ((intent.spec as any)?.kind as string | undefined) ?? "Intent";
  const run: any = { id, intentId, status: "queued", createdAt, updatedAt: createdAt, attempts: 0, templateKind };
  await saveRun(tenantId, run);

  await registerRunWithPolicy(id, intent.zoneId, tenantId);
  run.capability = await mintCapability(id, intent.repo, intent.zoneId, tenantId);
  run.updatedAt = now();
  await saveRun(tenantId, run);

  await runQueue.add("plan", { runId: id, tenantId });

  res.status(202).json(run as RunRecord);
});

app.get("/v1/runs", async (req: any, res) => {
  const tenantId = req.tenantId as string;
  res.json({ runs: await listRuns(tenantId) });
});

app.get("/v1/runs/:runId", async (req: any, res) => {
  const tenantId = req.tenantId as string;
  const run = await getRun(tenantId, req.params.runId);
  if (!run) return res.status(404).json({ error: "Not found" });
  res.json(run);
});

app.get("/v1/runs/:runId/plan", async (req: any, res) => {
  const tenantId = req.tenantId as string;
  const run = await getRun(tenantId, req.params.runId);
  if (!run) return res.status(404).json({ error: "Not found" });
  const intent = await getIntent(tenantId, run.intentId);
  if (!intent) return res.status(404).json({ error: "Intent not found" });

  const meta = (intent.spec as any)?.metadata ?? {};
  const provider = (meta?.vcs as string | undefined) === "gitlab" ? "gitlab" : "github";
  const title = (meta?.title as string | undefined) ?? ("PR Factory: " + intent.id);
  const branch = "agent/" + intent.id.toLowerCase();

  // Template patch routing is already implemented in this codebase (V3.x)
  // Generate patch via existing logic in this file's previous versions:
  // reuse generatePatch here and template packages via dynamic import from V3.1+
  const specAny = intent.spec as any;
  const kind = specAny?.kind as string | undefined;
  const labels = (specAny?.metadata?.labels ?? []) as string[];
  const isBackendApi = (kind === "BackendApiIntent") || labels.includes("backend-api");
  const isSdk = (kind === "SdkIntent") || labels.includes("sdk");
  const isFrontend = (kind === "FrontendIntent") || labels.includes("frontend");

  let patch: string;
  if (isBackendApi || isSdk || isFrontend) {
    const { generateBackendApiPatch, generateSdkPatch, generateFrontendPatch } = await import("@prf/templates");
    const language = (specAny?.intent?.stack?.language as string | undefined) ?? (specAny?.intent?.language as string | undefined) ?? "auto";
    const signals = { hasPackageJson: language === "node" || language === "auto" || language === "ts", hasOpenApi: !!specAny?.intent?.openapiHint };

    if (isBackendApi) {
      const endpointPath = (specAny?.intent?.endpoint?.path as string | undefined) ?? "/v1/hello";
      const method = ((specAny?.intent?.endpoint?.method as string | undefined) ?? "GET").toUpperCase();
      patch = generateBackendApiPatch({
        intentId: intent.id,
        title: String(title),
        endpointPath,
        method: (method === "POST" ? "POST" : "GET"),
        responseBodyExample: specAny?.intent?.endpoint?.responseExample ?? { ok: true },
        signals
      }).patch;
    } else if (isSdk) {
      patch = generateSdkPatch({
        intentId: intent.id,
        title: String(title),
        packageName: specAny?.intent?.packageName,
        language: (language === "python" ? "python" : language === "go" ? "go" : language === "java" ? "java" : language === "ts" ? "ts" : "auto") as any,
        semverBump: specAny?.intent?.semverBump ?? "patch",
        signals
      }).patch;
    } else {
      patch = generateFrontendPatch({
        intentId: intent.id,
        title: String(title),
        framework: specAny?.intent?.framework ?? "auto",
        bundleBudgetKb: specAny?.intent?.bundleBudgetKb ?? 250,
        signals
      }).patch;
    }
  } else {
    patch = generatePatch(intent.id, title).patch;
  }

  const repoWriteInput = { provider, repo: intent.repo, baseRef: intent.ref, branch, commitMessage: `prf: ${intent.id} ${title}`.slice(0,120), patch };

  const runGraphInput: any = { runId: run.id, repo: intent.repo, ref: branch, profile: "auto", targets: ["build","lint","unit","docs"], timeoutMinutes: 60 };

  // Expansion targets
  if (kind === "SdkIntent") {
    runGraphInput.targets.push("sdk_dryrun","sdk_changelog_check","sdk_api_surface","sdk_dts_diff","sdk_api_extractor");
  }
  if (kind === "FrontendIntent") {
    runGraphInput.targets.push("bundle_check");
  }

  const ac = specAny?.intent?.acceptanceCriteria as string[] | undefined;
  const body = prBodyTemplate({ intentId: intent.id, zoneId: intent.zoneId, acceptanceCriteria: ac });
  const openPrInput = { provider, repo: intent.repo, sourceBranch: branch, targetBranch: intent.ref, title, body };

  res.json({ repoWriteInput, runGraphInput, openPrInput, capability: run.capability });
});

app.post("/v1/runs/:runId/next-patch", async (req: any, res) => {
  const tenantId = req.tenantId as string;
  const run = await getRun(tenantId, req.params.runId);
  if (!run) return res.status(404).json({ error: "Not found" });
  const intent = await getIntent(tenantId, run.intentId);
  if (!intent) return res.status(404).json({ error: "Intent not found" });

  run.attempts = (run.attempts ?? 0) + 1;
  const title = (intent.spec as any)?.metadata?.title ?? intent.id;
  const { failingTarget, logs, previousPatch } = req.body ?? {};

  const { pluginFix, heuristicPatch } = await import("./fix-generator.js");
  const plug = await pluginFix({ intentId: intent.id, title: String(title), attempt: run.attempts, repo: intent.repo, ref: intent.ref, failingTarget, logs, previousPatch });

  const patch = (plug?.ok && plug.patch) ? plug.patch : heuristicPatch(intent.id, String(title), run.attempts, logs).patch;
  run.updatedAt = now();
  await saveRun(tenantId, run);
  res.json({ ok: true, attempt: run.attempts, patch, rationale: plug?.rationale ?? "heuristic" });
});

app.post("/v1/runs/:runId/complete", async (req: any, res) => {
  const tenantId = req.tenantId as string;
  const run = await getRun(tenantId, req.params.runId);
  if (!run) return res.status(404).json({ error: "Not found" });
  run.status = "completed";
  run.updatedAt = now();
  run.prUrl = req.body?.prUrl;
  await saveRun(tenantId, run);
  res.json(run);
});

app.post("/v1/runs/:runId/fail", async (req: any, res) => {
  const tenantId = req.tenantId as string;
  const run = await getRun(tenantId, req.params.runId);
  if (!run) return res.status(404).json({ error: "Not found" });
  run.status = "failed";
  run.updatedAt = now();
  run.lastError = req.body?.lastError ?? "failed";
  await saveRun(tenantId, run);
  res.json(run);
});

// KPIs / Reports (tenant scoped via intents join)
app.get("/v1/kpis/summary", async (req: any, res) => {
  const tenantId = req.tenantId as string;
  const repo = (req.query.repo as string | undefined) || undefined;
  const from = (req.query.from as string | undefined) || undefined;
  const to = (req.query.to as string | undefined) || undefined;
  const k = await computeKpis({ orchPool: dbEnabled() ? pool : null, policyPool, repo, from, to, tenantId } as any);
  res.json({ ok: true, kpis: k });
});

app.get("/v1/reports/poc.md", async (req: any, res) => {
  const tenantId = req.tenantId as string;
  const repo = (req.query.repo as string | undefined) || undefined;
  const from = (req.query.from as string | undefined) || undefined;
  const to = (req.query.to as string | undefined) || undefined;
  const k = await computeKpis({ orchPool: dbEnabled() ? pool : null, policyPool, repo, from, to, tenantId } as any);
  res.setHeader("Content-Type", "text/markdown; charset=utf-8");
  res.send(pocReportMarkdown(k));
});

app.get("/v1/reports/poc.csv", async (req: any, res) => {
  const tenantId = req.tenantId as string;
  const repo = (req.query.repo as string | undefined) || undefined;
  const from = (req.query.from as string | undefined) || undefined;
  const to = (req.query.to as string | undefined) || undefined;
  const k = await computeKpis({ orchPool: dbEnabled() ? pool : null, policyPool, repo, from, to, tenantId } as any);
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.send(pocReportCsvRows(k));
});

const port = Number(process.env.PORT ?? 8080);

(async () => {
  if (dbEnabled()) {
    pool = getPool() as any;
    await migrate(pool as any);
    log.info("orchestrator migrated Postgres schema");
    const policyDbUrl = process.env.PRF_POLICY_DB_URL ?? process.env.PRF_DB_URL;
    policyPool = new pg.Pool({ connectionString: policyDbUrl! });
  }
  app.listen(port, () => log.info({ port }, "orchestrator listening"));
})();
