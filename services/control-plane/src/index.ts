import express from "express";
import pino from "pino";
import fetch from "node-fetch";
import crypto from "crypto";
import { z } from "zod";
import Stripe from "stripe";
import { Queue } from "bullmq";
import Redis from "ioredis";
import { getPool, migrate } from "./db.js";
import { generateApiKey, hashKey, resolveTenantFromApiKey } from "./auth.js";
import { signSession, verifySession } from "./jwt.js";
import { hashPassword, verifyPassword } from "./password.js";
import { rateLimit } from "./rate_limit.js";
import { redisRateLimit } from "./redis_rate_limit.js";
import { verifyGitHubSignature, verifyGitLabToken } from "./webhooks.js";
import { ensureDefaultPlans, getPlan } from "./plans.js";
import { enforceQuotaOrThrow, getTenantLimits, getTenantUsageThisMonth } from "./quotas.js";
import { aggregateDaily, getDaily } from "./usage_aggregation.js";
import { reportExecutorMinutesToStripe } from "./stripe_metering.js";

const log = pino({ transport: { target: "pino-pretty" } });
const app = express();

// capture raw body for webhooks
app.use(express.json({
  limit: "6mb",
  verify: (req: any, _res, buf) => { req.rawBody = buf.toString("utf8"); }
}));

const pool = getPool();

const ORCH = process.env.PRF_ORCH ?? "http://localhost:8080";
const POLICY = process.env.PRF_POLICY ?? "http://localhost:8081";
const RATE = Number(process.env.PRF_RATE_LIMIT_PER_MINUTE ?? 120);
const REDIS_URL = process.env.PRF_REDIS_URL;
const redisUrl = REDIS_URL ?? "redis://localhost:6379";
const connection = new Redis(redisUrl, { maxRetriesPerRequest: null });
const webhookQueue = new Queue("prf-webhooks", { connection });

const stripeKey = process.env.STRIPE_SECRET_KEY;
const stripeWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
const stripe = stripeKey ? new Stripe(stripeKey, { apiVersion: "2024-06-20" as any }) : null;

app.get("/healthz", async (_req, res) => res.json({ ok: true }));

// SaaS auth:
// - Prefer Authorization: Bearer <jwt> for user sessions
// - Fallback: x-api-key for automation
app.use(async (req: any, res, next) => {
  const authz = req.header("authorization");
  if (authz?.startsWith("Bearer ")) {
    try {
      const claims = verifySession(authz.slice("Bearer ".length));
      req.tenantId = claims.tenantId;
      req.keyRole = claims.role;
      req.userId = claims.sub;
      req.userEmail = claims.email;
      return next();
    } catch {
      return res.status(401).json({ ok: false, error: "invalid_session" });
    }
  }

  const apiKey = req.header("x-api-key");
  if (!apiKey) { req.tenantId = null; return next(); }
  const t = await resolveTenantFromApiKey(pool, apiKey);
  if (!t) return res.status(401).json({ ok: false, error: "invalid_api_key" });
  req.tenantId = t.tenantId;
  req.keyRole = (t as any).role ?? "admin";
  next();
});

// Rate limiting per tenant

if (REDIS_URL) app.use(redisRateLimit({ redisUrl: REDIS_URL, perMinute: RATE }));
else app.use(rateLimit({ perMinute: RATE }));

// Admin bootstrap (protect in prod)
app.post("/v1/admin/bootstrap", async (req: any, res) => {
  const input = z.object({ tenantName: z.string().min(2), adminEmail: z.string().email() }).parse(req.body);
  const tenantId = "TEN_" + crypto.randomUUID();
  const userId = "USR_" + crypto.randomUUID();
  const apiKey = generateApiKey();
  const keyHash = hashKey(apiKey);

  await pool.query("insert into tenants(id,name) values($1,$2)", [tenantId, input.tenantName]);
  await pool.query("insert into users(id,tenant_id,email,role) values($1,$2,$3,$4)", [userId, tenantId, input.adminEmail, "admin"]);
  await pool.query("insert into api_keys(key_hash,tenant_id,name) values($1,$2,$3)", [keyHash, tenantId, "admin"]);
  await pool.query("insert into subscriptions(tenant_id,plan,status) values($1,$2,$3) on conflict do nothing", [tenantId, "trial", "active"]);

  res.json({ ok: true, tenantId, apiKey });
});

// Require tenant
app.use((req: any, res, next) => {
  if (!req.tenantId) return res.status(401).json({ ok: false, error: "missing_api_key" });
  next();
});



// Sessions (JWT)
app.post("/v1/users", async (req: any, res) => {
  if (req.keyRole !== "admin") return res.status(403).json({ ok:false, error:"admin_required" });
  const input = z.object({ email: z.string().email(), password: z.string().min(8), role: z.enum(["admin","member"]).optional().default("member") }).parse(req.body);
  const id = "USR_" + crypto.randomUUID();
  const ph = await hashPassword(input.password);
  await pool.query("insert into users(id,tenant_id,email,role,password_hash) values($1,$2,$3,$4,$5)", [id, req.tenantId, input.email, input.role, ph]);
  res.json({ ok: true, userId: id });
});

app.post("/v1/session/login", async (req: any, res) => {
  const input = z.object({ tenantId: z.string().min(4), email: z.string().email(), password: z.string().min(1) }).parse(req.body);
  // NOTE: tenantId is required for multi-tenant login
  const q = await pool.query("select id, role, password_hash from users where tenant_id=$1 and email=$2", [input.tenantId, input.email]);
  const u = q.rows[0];
  if (!u || !u.password_hash) return res.status(401).json({ ok:false, error:"invalid_credentials" });
  const ok = await verifyPassword(input.password, u.password_hash);
  if (!ok) return res.status(401).json({ ok:false, error:"invalid_credentials" });
  const token = signSession({ sub: u.id, tenantId: input.tenantId, role: u.role, email: input.email });
  res.json({ ok: true, token });
});

app.get("/v1/session/me", async (req: any, res) => {
  if (!req.userId) return res.status(401).json({ ok:false, error:"missing_session" });
  res.json({ ok: true, user: { id: req.userId, email: req.userEmail, role: req.keyRole, tenantId: req.tenantId } });
});
app.get("/v1/tenant", async (req: any, res) => {
  const q = await pool.query("select id,name,created_at from tenants where id=$1", [req.tenantId]);
  res.json({ ok: true, tenant: q.rows[0] });
});

app.post("/v1/api-keys", async (req: any, res) => {
  const input = z.object({ name: z.string().min(2), role: z.enum(["admin","member"]).optional().default("member") }).parse(req.body);
  const apiKey = generateApiKey();
  const keyHash = hashKey(apiKey);
  if (req.keyRole !== "admin") return res.status(403).json({ ok:false, error:"admin_required" });
  await pool.query("insert into api_keys(key_hash,tenant_id,name,role) values($1,$2,$3,$4)", [keyHash, req.tenantId, input.name, input.role]);
  res.json({ ok: true, apiKey });
});

app.get("/v1/api-keys", async (req: any, res) => {
  const q = await pool.query("select name, role, created_at, revoked_at from api_keys where tenant_id=$1 order by created_at desc", [req.tenantId]);
  res.json({ ok: true, keys: q.rows });
});



app.post("/v1/api-keys/revoke", async (req: any, res) => {
  if (req.keyRole !== "admin") return res.status(403).json({ ok:false, error:"admin_required" });
  const input = z.object({ name: z.string().min(1) }).parse(req.body);
  await pool.query("update api_keys set revoked_at=now() where tenant_id=$1 and name=$2 and revoked_at is null", [req.tenantId, input.name]);
  await webhookQueue.add('webhook', { tenantId: req.tenantId, provider, idempotencyKey: idem });
  res.json({ ok: true });
});

app.get("/v1/subscription", async (req: any, res) => {
  const q = await pool.query("select * from subscriptions where tenant_id=$1", [req.tenantId]);
  res.json({ ok: true, subscription: q.rows[0] });
});

app.get("/v1/limits", async (req: any, res) => {
  if (req.keyRole !== "admin") return res.status(403).json({ ok:false, error:"admin_required" });
  const lim = await getTenantLimits(pool, req.tenantId);
  const use = await getTenantUsageThisMonth(pool, req.tenantId);
  res.json({ ok: true, limits: lim, usage: use });
});

// Stripe checkout
app.post("/v1/billing/checkout", async (req: any, res) => {
  if (req.keyRole !== "admin") return res.status(403).json({ ok:false, error:"admin_required" });
  if (!stripe) return res.status(501).json({ ok: false, error: "stripe_not_configured" });
  const input = z.object({ planId: z.string() }).parse(req.body);
  const plan = await getPlan(pool, input.planId);
  if (!plan?.priceId) return res.status(400).json({ ok: false, error: "plan_not_configured" });

  const subQ = await pool.query("select stripe_customer_id from subscriptions where tenant_id=$1", [req.tenantId]);
  let customerId = subQ.rows[0]?.stripe_customer_id as string | undefined;

  if (!customerId) {
    const c = await stripe.customers.create({ metadata: { tenantId: req.tenantId } });
    customerId = c.id;
    await pool.query("update subscriptions set stripe_customer_id=$1, updated_at=now() where tenant_id=$2", [customerId, req.tenantId]);
  }

  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: customerId,
    line_items: [{ price: plan.priceId, quantity: 1 }],
    success_url: (process.env.PRF_BILLING_SUCCESS_URL ?? "http://localhost:3000/") + "?billing=success",
    cancel_url: (process.env.PRF_BILLING_CANCEL_URL ?? "http://localhost:3000/") + "?billing=cancel",
    metadata: { tenantId: req.tenantId, planId: input.planId }
  });

  res.json({ ok: true, url: session.url, sessionId: session.id });
});

// Billing portal
app.post("/v1/billing/portal", async (req: any, res) => {
  if (req.keyRole !== "admin") return res.status(403).json({ ok:false, error:"admin_required" });
  if (!stripe) return res.status(501).json({ ok: false, error: "stripe_not_configured" });
  const q = await pool.query("select stripe_customer_id from subscriptions where tenant_id=$1", [req.tenantId]);
  const cust = q.rows[0]?.stripe_customer_id;
  if (!cust) return res.status(400).json({ ok: false, error: "no_customer" });

  const session = await stripe.billingPortal.sessions.create({
    customer: cust,
    return_url: process.env.PRF_BILLING_RETURN_URL ?? "http://localhost:3000/"
  });
  res.json({ ok: true, url: session.url });
});

// Stripe webhook
app.post("/v1/webhooks/stripe", async (req: any, res) => {
  if (!stripe || !stripeWebhookSecret) return res.status(501).json({ ok: false, error: "stripe_webhook_not_configured" });

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(req.rawBody ?? "", req.header("stripe-signature") ?? "", stripeWebhookSecret);
  } catch {
    return res.status(400).json({ ok: false, error: "invalid_stripe_signature" });
  }

  await pool.query("insert into stripe_events(id,tenant_id,type,payload) values($1,$2,$3,$4) on conflict do nothing",
    [event.id, (event.data.object as any)?.metadata?.tenantId ?? null, event.type, event as any]);

  if (event.type === "checkout.session.completed") {
    const sess: any = event.data.object;
    const tenantId = sess.metadata?.tenantId;
    const planId = sess.metadata?.planId;
    const subId = sess.subscription;
    const custId = sess.customer;
    if (tenantId && planId) {
      await pool.query("update subscriptions set plan=$1, status='active', stripe_subscription_id=$2, stripe_customer_id=$3, updated_at=now() where tenant_id=$4",
        [planId, subId ?? null, custId ?? null, tenantId]);
    }
  }

  res.json({ ok: true });
});

function tenantHeaders(req: any) {
  return { "Content-Type": "application/json", "x-tenant-id": req.tenantId as string };
}

async function proxyJson(req: any, res: any, upstreamUrl: string, method: string) {
  try {
    const r = await fetch(upstreamUrl, {
      method,
      headers: tenantHeaders(req),
      body: method == "GET" ? undefined : JSON.stringify(req.body)
    });
    res.status(r.status).send(await r.text());
  } catch (e: any) {
    log.error({ err: e, upstreamUrl, method }, "upstream request failed");
    res.status(502).json({ ok: false, error: "upstream_unavailable", upstreamUrl, method });
  }
}

// Quota enforcement on run creation
app.post("/v1/runs", async (req: any, res) => {
  const check = await enforceQuotaOrThrow(pool, req.tenantId, { runs: 1 });
  if (!check.ok) return res.status(402).json(check);
  await pool.query("insert into usage_events(tenant_id,event_type,quantity,repo) values($1,'run_started',1,$2)", [req.tenantId, req.body?.repo ?? null]);
  return proxyJson(req, res, ORCH + "/v1/runs", "POST");
});

app.get("/v1/zones", async (req: any, res) => proxyJson(req, res, POLICY + "/v1/zones", "GET"));
app.post("/v1/zones", async (req: any, res) => proxyJson(req, res, POLICY + "/v1/zones", "POST"));
app.get("/v1/intents", async (req: any, res) => proxyJson(req, res, ORCH + "/v1/intents", "GET"));
app.post("/v1/intents", async (req: any, res) => proxyJson(req, res, ORCH + "/v1/intents", "POST"));
app.get("/v1/runs", async (req: any, res) => proxyJson(req, res, ORCH + "/v1/runs", "GET"));

app.get("/v1/kpis/summary", async (req: any, res) => {
  try {
    const url = ORCH + "/v1/kpis/summary" + (req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : "");
    const r = await fetch(url, { headers: { "x-tenant-id": req.tenantId } });
    res.status(r.status).send(await r.text());
  } catch (e: any) {
    log.error({ err: e }, "kpis upstream failed");
    res.status(502).json({ ok: false, error: "upstream_unavailable", upstream: "orchestrator/kpis" });
  }
});

app.get("/v1/reports/poc.md", async (req: any, res) => {
  try {
    const url = ORCH + "/v1/reports/poc.md" + (req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : "");
    const r = await fetch(url, { headers: { "x-tenant-id": req.tenantId } });
    res.setHeader("Content-Type", "text/markdown; charset=utf-8");
    res.status(r.status).send(await r.text());
  } catch (e: any) {
    log.error({ err: e }, "report markdown upstream failed");
    res.status(502).json({ ok: false, error: "upstream_unavailable", upstream: "orchestrator/report-md" });
  }
});

app.get("/v1/reports/poc.csv", async (req: any, res) => {
  try {
    const url = ORCH + "/v1/reports/poc.csv" + (req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : "");
    const r = await fetch(url, { headers: { "x-tenant-id": req.tenantId } });
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.status(r.status).send(await r.text());
  } catch (e: any) {
    log.error({ err: e }, "report csv upstream failed");
    res.status(502).json({ ok: false, error: "upstream_unavailable", upstream: "orchestrator/report-csv" });
  }
});

app.post("/v1/usage/emit", async (req: any, res) => {
  const input = z.object({
    eventType: z.enum(["run_started","run_completed","executor_minute","pr_created"]),
    quantity: z.number().int().min(1).max(10_000),
    runId: z.string().optional(),
    repo: z.string().optional()
  }).parse(req.body);

  const check = await enforceQuotaOrThrow(pool, req.tenantId, { execMinutes: input.eventType === "executor_minute" ? input.quantity : 0 });
  if (!check.ok) return res.status(402).json(check);

  await pool.query("insert into usage_events(tenant_id,event_type,quantity,run_id,repo) values($1,$2,$3,$4,$5)",
    [req.tenantId, input.eventType, input.quantity, input.runId ?? null, input.repo ?? null]);
  res.json({ ok: true });
});



app.post("/v1/admin/usage/aggregate-day", async (req: any, res) => {
  if (req.keyRole !== "admin") return res.status(403).json({ ok:false, error:"admin_required" });
  const input = z.object({ day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).parse(req.body);
  const out = await aggregateDaily(pool, req.tenantId, input.day);
  res.json(out);
});

app.post("/v1/admin/usage/report-stripe", async (req: any, res) => {
  if (req.keyRole !== "admin") return res.status(403).json({ ok:false, error:"admin_required" });
  if (!stripe) return res.status(501).json({ ok:false, error:"stripe_not_configured" });
  const input = z.object({ day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).parse(req.body);

  await aggregateDaily(pool, req.tenantId, input.day);
  const rows = await getDaily(pool, req.tenantId, input.day);
  const exec = rows.find(r => r.event_type === "executor_minute")?.total ?? 0;

  const out = await reportExecutorMinutesToStripe({ pool, stripe, tenantId: req.tenantId, day: input.day, minutes: Number(exec) });
  res.json(out);
});



// Webhook rules (admin)
app.get("/v1/admin/webhook-rules", async (req: any, res) => {
  if (req.keyRole !== "admin") return res.status(403).json({ ok:false, error:"admin_required" });
  const q = await pool.query("select id,provider,event_type,repo_pattern,intent_kind,enabled,created_at from webhook_rules where tenant_id=$1 order by id desc", [req.tenantId]);
  res.json({ ok:true, rules: q.rows });
});

app.post("/v1/admin/webhook-rules", async (req: any, res) => {
  if (req.keyRole !== "admin") return res.status(403).json({ ok:false, error:"admin_required" });
  const input = z.object({
    provider: z.enum(["github","gitlab"]),
    eventType: z.string().min(1),
    repoPattern: z.string().min(1).default("*"),
    intentKind: z.enum(["BackendApiIntent","SdkIntent","FrontendIntent"]),
    intentSpec: z.any(),
    enabled: z.boolean().optional().default(true)
  }).parse(req.body);
  const q = await pool.query(
    "insert into webhook_rules(tenant_id,provider,event_type,repo_pattern,intent_kind,intent_spec,enabled) values($1,$2,$3,$4,$5,$6,$7) returning id",
    [req.tenantId, input.provider, input.eventType, input.repoPattern, input.intentKind, input.intentSpec, input.enabled]
  );
  res.json({ ok:true, id: q.rows[0].id });
});

app.post("/v1/admin/webhook-rules/toggle", async (req: any, res) => {
  if (req.keyRole !== "admin") return res.status(403).json({ ok:false, error:"admin_required" });
  const input = z.object({ id: z.number().int(), enabled: z.boolean() }).parse(req.body);
  await pool.query("update webhook_rules set enabled=$1 where tenant_id=$2 and id=$3", [input.enabled, req.tenantId, input.id]);
  res.json({ ok:true });
});

app.get("/v1/usage/summary", async (req: any, res) => {
  const q = await pool.query("select event_type, sum(quantity)::int as total from usage_events where tenant_id=$1 group by event_type order by event_type",
    [req.tenantId]);
  res.json({ ok: true, usage: q.rows });
});

app.get("/v1/webhooks/events", async (req: any, res) => {
  const q = await pool.query("select provider, received_at from webhook_events where tenant_id=$1 order by received_at desc limit 100", [req.tenantId]);
  res.json({ ok: true, events: q.rows });
});

// GitHub/GitLab webhooks with verification
app.post("/v1/webhooks/:provider", async (req: any, res) => {
  const provider = z.enum(["github","gitlab"]).parse(req.params.provider);
  const idem = req.header("idempotency-key");
  if (!idem) return res.status(400).json({ ok: false, error: "missing_idempotency_key" });

  if (provider === "github") {
    const secret = process.env.PRF_GITHUB_WEBHOOK_SECRET;
    if (!secret) return res.status(501).json({ ok: false, error: "github_webhook_secret_not_configured" });
    const ok = verifyGitHubSignature(secret, req.rawBody ?? JSON.stringify(req.body), req.header("x-hub-signature-256"));
    if (!ok) return res.status(401).json({ ok: false, error: "invalid_signature" });
  } else {
    const token = process.env.PRF_GITLAB_WEBHOOK_TOKEN;
    if (!token) return res.status(501).json({ ok: false, error: "gitlab_webhook_token_not_configured" });
    const ok = verifyGitLabToken(token, req.header("x-gitlab-token"));
    if (!ok) return res.status(401).json({ ok: false, error: "invalid_token" });
  }

  try {
    // Normalize event name + repo/ref for routing (V4.6)
let providerEvent = "unknown";
let repo: string | null = null;
let ref: string | null = null;

if (provider === "github") {
  const ghEvent = req.header("x-github-event") ?? "github";
  const action = (req.body as any)?.action;
  providerEvent = action ? `${ghEvent}.${action}` : ghEvent;
  repo = (req.body as any)?.repository?.full_name ?? null;
  const ghRef = (req.body as any)?.ref as string | undefined;
  if (ghRef && ghRef.startsWith("refs/heads/")) ref = ghRef.replace("refs/heads/",""); 
  ref = ref ?? (req.body as any)?.pull_request?.base?.ref ?? null;
} else {
  const kind = (req.body as any)?.object_kind ?? "gitlab";
  const ev = (req.body as any)?.event_type;
  providerEvent = ev ? `${kind}.${ev}` : String(kind);
  repo = (req.body as any)?.project?.path_with_namespace ?? null;
  ref = (req.body as any)?.object_attributes?.target_branch ?? null;
}

await pool.query(
  "insert into webhook_events(idempotency_key,tenant_id,provider,provider_event,repo,ref,payload) values($1,$2,$3,$4,$5,$6,$7)",
  [idem, req.tenantId, provider, providerEvent, repo, ref, req.body]
);

  } catch {
    return res.json({ ok: true, deduped: true });
  }
  res.json({ ok: true });
});

const port = Number(process.env.PORT ?? 8090);

(async () => {
  await migrate(pool);
  await ensureDefaultPlans(pool);
  app.listen(port, () => log.info({ port }, "control-plane listening"));
})();
