import { Worker } from "bullmq";
import Redis from "ioredis";
import pg from "pg";
import fetch from "node-fetch";
import pino from "pino";

const log = pino({ transport: { target: "pino-pretty" } });

const REDIS = process.env.PRF_REDIS_URL ?? "redis://localhost:6379";
const DB = process.env.PRF_DB_URL;
const ORCH = process.env.PRF_ORCH ?? "http://localhost:8080";
const DEFAULT_ZONE = process.env.PRF_DEFAULT_ZONE_ID ?? "ZONE_default";

if (!DB) throw new Error("Missing PRF_DB_URL");

const pool = new pg.Pool({ connectionString: DB });
const connection = new Redis(REDIS, { maxRetriesPerRequest: null });

function match(pattern: string, value: string) {
  if (pattern === "*" || pattern === "") return true;
  const esc = pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  return new RegExp("^" + esc + "$").test(value);
}

async function loadWebhook(tenantId: string, provider: string, idempotencyKey: string) {
  const q = await pool.query(
    "select payload, provider_event, repo, ref from webhook_events where tenant_id=$1 and provider=$2 and idempotency_key=$3",
    [tenantId, provider, idempotencyKey]
  );
  return q.rows[0] ?? null;
}

async function markDispatched(tenantId: string, idempotencyKey: string, ruleId: number) {
  try {
    await pool.query(
      "insert into webhook_dispatches(tenant_id,idempotency_key,rule_id) values($1,$2,$3)",
      [tenantId, idempotencyKey, ruleId]
    );
    return true;
  } catch {
    return false;
  }
}


async function loadRules(tenantId: string, provider: string, eventType: string) {
  const q = await pool.query(
    "select * from webhook_rules where tenant_id=$1 and provider=$2 and event_type=$3 and enabled=true order by id asc",
    [tenantId, provider, eventType]
  );
  return q.rows;
}

async function createIntentAndRun(tenantId: string, repo: string, ref: string, zoneId: string, spec: any) {
  const r1 = await fetch(ORCH + "/v1/intents", {
    method: "POST",
    headers: { "Content-Type":"application/json", "x-tenant-id": tenantId },
    body: JSON.stringify({ repo, ref, zoneId, spec })
  });
  const intent = await r1.json();
  if (!r1.ok) throw new Error("intent create failed: " + JSON.stringify(intent));

  const r2 = await fetch(ORCH + "/v1/runs", {
    method: "POST",
    headers: { "Content-Type":"application/json", "x-tenant-id": tenantId },
    body: JSON.stringify({ intentId: intent.id })
  });
  const run = await r2.json();
  if (!r2.ok) throw new Error("run create failed: " + JSON.stringify(run));
  return { intent, run };
}

new Worker("prf-webhooks", async (job) => {
  const { tenantId, provider, idempotencyKey } = job.data as any;
  const row = await loadWebhook(tenantId, provider, idempotencyKey);
  if (!row) return { ok: false, error: "missing_payload" };
  const payload = row.payload;
  const storedEventType = row.provider_event as string | null;
  const storedRepo = row.repo as string | null;
  const storedRef = row.ref as string | null;

  let eventType = storedEventType ?? "unknown";
  if (provider === "github") {
    if (payload.pull_request && payload.action) eventType = `pull_request.${payload.action}`;
    else if (payload.ref) eventType = "push";
  } else {
    if (payload.object_kind && payload.event_type) eventType = `${payload.object_kind}.${payload.event_type}`;
    else if (payload.object_kind) eventType = String(payload.object_kind);
  }

  const rules = await loadRules(tenantId, provider, eventType);
  if (!rules.length) return { ok: true, ignored: true, eventType };

  const repo = storedRepo ?? (provider === "github"
    ? (payload.repository?.full_name ?? payload.project?.path_with_namespace)
    : (payload.project?.path_with_namespace ?? payload.repository?.path_with_namespace));
  const ref = storedRef ?? (provider === "github"
    ? (payload.pull_request?.base?.ref ?? "main")
    : (payload.object_attributes?.target_branch ?? "main"));

  for (const rule of rules) {
    const okDispatch = await markDispatched(tenantId, idempotencyKey, Number(rule.id));
    if (!okDispatch) continue; // deduped
    if (!repo || !match(rule.repo_pattern, repo)) continue;
    const spec = rule.intent_spec;
    spec.kind = rule.intent_kind;
    spec.metadata = spec.metadata ?? {};
    spec.metadata.vcs = provider;
    spec.metadata.labels = (spec.metadata.labels ?? []).concat(["webhook"]);
    const zoneId = spec.intent?.zoneId ?? DEFAULT_ZONE;
    await createIntentAndRun(tenantId, repo, ref, zoneId, spec);
  }

  return { ok: true, eventType, rulesApplied: rules.length };
}, { connection }).on("completed", (job, result) => log.info({ id: job.id, result }, "webhook processed"))
  .on("failed", (job, err) => log.error({ id: job?.id, err: String(err) }, "webhook failed"));
