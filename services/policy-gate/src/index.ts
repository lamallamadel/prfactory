import express from "express";
import pino from "pino";
import crypto from "crypto";
import { minimatch } from "minimatch";
import { ToolInvokeRequest, ToolInvokeResponse, ToolName, ZonePolicy } from "@prf/contracts";
import { mintCapabilityToken, verifyCapabilityToken } from "./capabilities.js";
import { exportJsonl } from "./exporter.js";
import { dbEnabled, getPool, migrate } from "./db.js";
import { verifySig } from "./events.js";

const log = pino({ transport: { target: "pino-pretty" } });

const JWT_SECRET = process.env.PRF_JWT_SECRET ?? "dev-secret-change-me";
const EVENT_SECRET = process.env.PRF_EVENT_SECRET ?? "dev-event-secret-change-me";

const ALLOWED_HOSTS = (process.env.PRF_ALLOWED_HOSTS ?? "").split(",").map(s => s.trim()).filter(Boolean);
const ALLOWED_REPOS = (process.env.PRF_ALLOWED_REPOS ?? "").split(",").map(s => s.trim()).filter(Boolean);

function repoAllowed(repo: string) {
  if (!ALLOWED_REPOS.length) return true;
  return ALLOWED_REPOS.includes(repo);
}


function hostAllowed(host: string) {
  if (!ALLOWED_HOSTS.length) return true;
  return ALLOWED_HOSTS.includes(host);
}


/**
 * Stores: prefer Postgres if PRF_DB_URL is set; else in-memory (dev).
 */
const memZones = new Map<string, any>();
const memRuns = new Map<string, any>();
const memAudit: string[] = [];

let pool: any = null;

function now() { return new Date().toISOString(); }

function hashEvent(obj: any) {
  const canon = JSON.stringify(obj, Object.keys(obj).sort());
  return crypto.createHash("sha256").update(canon).digest("hex");
}

async function appendAudit(tenantId: string, evt: any) {
  const ts = now();
  const prevHash = await lastAuditHash(tenantId, evt.runId);
  const base = { ...evt, ts, hashPrev: prevHash };
  const hash = hashEvent(base);
  const line = JSON.stringify({ ...base, hash });

  if (!dbEnabled()) {
    memAudit.push(line);
    return;
  }
  await pool.query(
    "insert into audit_events(tenant_id,run_id,event_type,payload,ts,hash_prev,hash) values($1,$2,$3,$4,$5,$6,$7)",
    [tenantId, evt.runId ?? null, evt.type, base, ts, prevHash, hash]
  );
}

async function lastAuditHash(tenantId: string, runId?: string) {
  if (!dbEnabled()) {
    if (!memAudit.length) return undefined;
    try { return JSON.parse(memAudit[memAudit.length-1]).hash; } catch { return undefined; }
  }
  const q = runId
    ? await pool.query("select hash from audit_events where tenant_id=$1 and run_id=$2 order by id desc limit 1", [tenantId, runId])
    : await pool.query("select hash from audit_events where tenant_id=$1 order by id desc limit 1", [tenantId]);
  return q.rows[0]?.hash;
}

function getToolRules(policy: ZonePolicy, tool: ToolName): Record<string, any> | undefined {
  const entry = policy.tooling?.allow?.find(a => a.tool === tool);
  return entry?.rules as any;
}

function policyAllows(policy: ZonePolicy, tool: ToolName): { ok: boolean; reason?: string } {
  const deny = policy.tooling?.deny?.some(d => d.tool === tool);
  if (deny) return { ok: false, reason: `Tool ${tool} denied by policy` };
  const allow = policy.tooling?.allow?.some(a => a.tool === tool);
  if (!allow) return { ok: false, reason: `Tool ${tool} not allowlisted` };
  return { ok: true };
}

function matchesAny(path: string, patterns: string[] = []) {
  return patterns.some(p => minimatch(path, p, { dot: true, nocase: false }));
}

function diffPaths(patch: string): string[] {
  const out: string[] = [];
  const re = /^diff --git a\/(.+?) b\/(.+)$/gm;
  let m: RegExpExecArray | null;
  while ((m = re.exec(patch)) !== null) out.push(m[1], m[2]);
  return Array.from(new Set(out.map(s => s.replace(/^a\//, "").replace(/^b\//, ""))));
}

function enforceToolRules(policy: ZonePolicy, tool: ToolName, input: any): { ok: boolean; reason?: string } {
  const rules = getToolRules(policy, tool) ?? {};
  const denyPaths: string[] = rules.denyPaths ?? [];

  if (tool === "RepoRead") {
    const p = input.path as string | undefined;
    if (p && matchesAny(p, denyPaths)) return { ok: false, reason: `RepoRead denied path: ${p}` };
  }

  if (tool === "RepoWrite") {
    const patch = String(input.patch ?? "");
    const maxPatchBytes = Number(rules.maxPatchBytes ?? 500000);
    if (Buffer.byteLength(patch, "utf8") > maxPatchBytes) return { ok: false, reason: "Patch too large" };
    const paths = diffPaths(patch);
    const bad = paths.find(p => matchesAny(p, denyPaths));
    if (bad) return { ok: false, reason: `RepoWrite denied path in patch: ${bad}` };
    const allowedBranchPattern = rules.allowedBranchPattern ? new RegExp(rules.allowedBranchPattern) : /^agent\/.+$/;
    const branch = String(input.branch ?? "");
    if (!allowedBranchPattern.test(branch)) return { ok: false, reason: "Branch not allowed by policy" };
  }

  if (tool === "RunGraph") {
    const allowedTargets: string[] = rules.allowedTargets ?? ["build", "lint", "format", "unit", "docs"];
    const targets: string[] = input.targets ?? [];
    const bad = targets.find(t => !allowedTargets.includes(t));
    if (bad) return { ok: false, reason: `RunGraph target not allowed: ${bad}` };
    const maxTimeout = Number(rules.maxTimeoutMinutes ?? 90);
    if (Number(input.timeoutMinutes ?? 0) > maxTimeout) return { ok: false, reason: "RunGraph timeout too high" };
  }
  return { ok: true };
}

function requiredToolsFromPolicy(policy: ZonePolicy): string[] {
  return policy.tooling?.allow?.map(a => a.tool) ?? [];
}

async function loadZone(tenantId: string, zoneId: string) {
  if (!dbEnabled()) return memZones.get(zoneId);
  const q = await pool.query("select * from zones where tenant_id=$1 and id=$2", [tenantId, zoneId]);
  const r = q.rows[0];
  if (!r) return null;
  return { id: r.id, name: r.name, description: r.description, policy: r.policy, createdAt: r.created_at };
}

async function loadRun(tenantId: string, runId: string) {
  if (!dbEnabled()) return memRuns.get(runId);
  const q = await pool.query("select * from runs where tenant_id=$1 and id=$2", [tenantId, runId]);
  const r = q.rows[0];
  if (!r) return null;
  return { id: r.id, zoneId: r.zone_id, toolCalls: r.tool_calls, iterations: r.iterations, executorMinutes: r.executor_minutes, capability: r.capability };
}

async function saveRun(tenantId: string, run: any) {
  if (!dbEnabled()) { memRuns.set(run.id, run); return; }
  await pool.query(
    "insert into runs(tenant_id,id,zone_id,tool_calls,iterations,executor_minutes,capability) values($1,$2,$3,$4,$5,$6,$7) " +
    "on conflict(id) do update set tool_calls=excluded.tool_calls, iterations=excluded.iterations, executor_minutes=excluded.executor_minutes, capability=excluded.capability",
    [tenantId, run.id, run.zoneId, run.toolCalls, run.iterations, run.executorMinutes, run.capability ?? null]
  );
}

const app = express();
app.use(express.json({ limit: "10mb", verify: (req: any, _res, buf) => { req.rawBody = buf.toString("utf8"); } }));

// V4.1: tenant partitioning via header
app.use((req: any, res, next) => {
  const tid = req.header("x-tenant-id");
  if (!tid) return res.status(401).json({ ok: false, error: "missing_tenant" });
  req.tenantId = tid;
  next();
});

app.get("/healthz", async (_, res) => {
  res.json({ ok: true, db: dbEnabled() });
});

app.post("/v1/events/executor-finished", async (req: any, res) => {
  // Signed exact accounting event from executor
  const sig = String(req.header("x-prf-signature") ?? "");
  const body = req.rawBody ?? JSON.stringify(req.body ?? {});
  if (!sig || !verifySig(EVENT_SECRET, body, sig)) return res.status(403).json({ ok: false, error: "bad signature" });

  const { runId, durationSeconds, backend, runHash } = req.body ?? {};
  const run = await loadRun(req.tenantId, runId);
  if (!run) return res.status(404).json({ ok: false, error: "unknown runId" });

  const minutes = Math.max(0, Math.ceil(Number(durationSeconds ?? 0) / 60));
  run.executorMinutes += minutes;
  await saveRun(req.tenantId, run);
  await appendAudit(req.tenantId, { type: "executor.finished", runId, backend, runHash, durationSeconds, minutes });

  res.json({ ok: true, minutes, totalExecutorMinutes: run.executorMinutes });
});

app.post("/v1/capabilities/mint", async (req, res) => {
  const { runId, repo, zoneId } = req.body ?? {};
  const run = await loadRun(req.tenantId, runId);
  const zone = await loadZone(req.tenantId, zoneId ?? run?.zoneId);
  if (!run || !zone) return res.status(404).json({ ok: false, error: "Unknown run/zone" });

  const ttl = zone.policy.identity?.sessionTTLMinutes ?? 30;
  const branchPrefix = zone.policy.identity?.branchPrefix ?? "agent/";
  const tools = requiredToolsFromPolicy(zone.policy);

  const sessionId = "sess_" + crypto.randomUUID();
  const { token, claims } = mintCapabilityToken({ secret: JWT_SECRET, sessionId, ttlMinutes: ttl, repo, branchPrefix, tools });

  run.capability = token;
  await saveRun(req.tenantId, run);
  await appendAudit(req.tenantId, { type: "capability.minted", runId, zoneId: zone.id, claims: { sub: claims.sub, exp: claims.exp, scopes: claims.scopes } });

  res.json({ ok: true, token, claims });
});

app.get("/v1/audit/events", async (req, res) => {
  const runId = req.query.runId as string | undefined;
  res.setHeader("Content-Type", "application/jsonl");
  if (!dbEnabled()) {
    for (const line of memAudit) if (!runId || line.includes(`"runId":"${runId}"`)) res.write(line + "\n");
    return res.end();
  }
  const q = runId
    ? await pool.query("select payload,hash from audit_events where tenant_id=$1 and run_id=$2 order by id asc", [req.tenantId, runId])
    : await pool.query("select payload,hash from audit_events where tenant_id=$1 order by id asc", [req.tenantId]);
  for (const r of q.rows) res.write(JSON.stringify({ ...r.payload, hash: r.hash }) + "\n");
  res.end();
});

app.post("/v1/audit/export", async (req, res) => {
  const { runId, target } = req.body ?? {};
  let lines: string[] = [];
  if (!dbEnabled()) {
    lines = runId ? memAudit.filter(l => l.includes(`"runId":"${runId}"`)) : memAudit;
  } else {
    const q = runId
      ? await pool.query("select payload,hash from audit_events where tenant_id=$1 and run_id=$2 order by id asc", [req.tenantId, runId])
      : await pool.query("select payload,hash from audit_events where tenant_id=$1 order by id asc", [req.tenantId]);
    lines = q.rows.map((r: any) => JSON.stringify({ ...r.payload, hash: r.hash }));
  }

  const fileName = `witness-${runId ?? "all"}-${Date.now()}.jsonl`;
  try {
    const out = await exportJsonl(lines, target ?? { kind: "local", dir: "./exports" }, fileName);
    await appendAudit(req.tenantId, { type: "audit.exported", runId: runId ?? null, location: out.location });
    res.json({ ok: true, ...out });
  } catch (e: any) {
    log.error(e, "export failed");
    res.status(500).json({ ok: false, error: e?.message ?? String(e) });
  }
});

app.post("/v1/zones", async (req, res) => {
  const id = "ZONE_" + crypto.randomUUID();
  const createdAt = now();
  const { name, description, policy } = req.body ?? {};
  const zone = { id, name, description, policy, createdAt };

  if (!dbEnabled()) memZones.set(id, zone);
  else await pool.query("insert into zones(tenant_id,id,name,description,policy,created_at) values($1,$2,$3,$4,$5,$6)", [req.tenantId, id, name, description ?? null, policy, createdAt]);

  await appendAudit(req.tenantId, { type: "zone.created", zoneId: id });
  res.status(201).json(zone);
});

app.get("/v1/zones", async (req: any, res) => {
  if (!dbEnabled()) return res.json({ zones: Array.from(memZones.values()) });
  const q = await pool.query("select * from zones where tenant_id=$1 order by created_at desc", [req.tenantId]);
  res.json({ zones: q.rows.map((r: any) => ({ id: r.id, name: r.name, description: r.description, policy: r.policy, createdAt: r.created_at })) });
});

app.post("/v1/runs/register", async (req, res) => {
  const { runId, zoneId } = req.body ?? {};
  const run = { id: runId, zoneId, toolCalls: 0, iterations: 0, executorMinutes: 0, capability: null };
  await saveRun(req.tenantId, run);
  await appendAudit(req.tenantId, { type: "run.registered", runId, zoneId });
  res.json({ ok: true });
});

app.post("/v1/tools/invoke", async (req, res) => {
  const body = req.body as ToolInvokeRequest;

  const run = await loadRun(req.tenantId, body.runId);
  if (!run) return res.status(404).json({ ok: false, deniedReason: "Unknown runId" } satisfies ToolInvokeResponse);
  const zone = await loadZone(req.tenantId, run.zoneId);
  if (!zone) return res.status(404).json({ ok: false, deniedReason: "Unknown zoneId" } satisfies ToolInvokeResponse);

  // V2.6: Host allowlist enforcement (banking-grade)
const provider = (body as any).input?.provider as string | undefined;
  if (provider === "github") {
    if (!hostAllowed("github.com")) {
      const reason = "Host github.com not allowed";
      await appendAudit(req.tenantId, { type: "tool.denied", runId: body.runId, tool: body.tool, reason });
      return res.status(403).json({ ok: false, deniedReason: reason } satisfies ToolInvokeResponse);
    }
  }
  if (provider === "gitlab") {
    const base = process.env.PRF_GITLAB_BASE_HOST ?? "gitlab.com";
    if (!hostAllowed(base)) {
      const reason = `Host ${base} not allowed`;
      await appendAudit(req.tenantId, { type: "tool.denied", runId: body.runId, tool: body.tool, reason });
      return res.status(403).json({ ok: false, deniedReason: reason } satisfies ToolInvokeResponse);
    }
  }

// V2.8: Repo allowlist enforcement (banking-grade)
const repo = (body as any).input?.repo as string | undefined;
if (repo && !repoAllowed(repo)) {
  const reason = `Repo not allowed: ${repo}`;
  await appendAudit(req.tenantId, { type: "tool.denied", runId: body.runId, tool: body.tool, reason });
  return res.status(403).json({ ok: false, deniedReason: reason } satisfies ToolInvokeResponse);
}

// Optional capability auth
  const auth = req.header("authorization");
  if (auth?.startsWith("Bearer ")) {
    try {
      const token = auth.slice("Bearer ".length);
      const claims = verifyCapabilityToken(JWT_SECRET, token);
      if (!claims.scopes.tools.includes(body.tool)) {
        const reason = "Capability token does not allow this tool";
        await appendAudit(req.tenantId, { type: "tool.denied", runId: body.runId, tool: body.tool, reason });
        return res.status(403).json({ ok: false, deniedReason: reason } satisfies ToolInvokeResponse);
      }
    } catch {
      const reason = "Invalid/expired capability token";
      await appendAudit(req.tenantId, { type: "tool.denied", runId: body.runId, tool: body.tool, reason });
      return res.status(403).json({ ok: false, deniedReason: reason } satisfies ToolInvokeResponse);
    }
  }

  const policy = zone.policy ?? {};
  const allow = policyAllows(policy, body.tool);
  if (!allow.ok) {
    await appendAudit(req.tenantId, { type: "tool.denied", runId: body.runId, tool: body.tool, reason: allow.reason });
    return res.status(403).json({ ok: false, deniedReason: allow.reason } satisfies ToolInvokeResponse);
  }

  run.toolCalls++;
  const maxToolCalls = policy.budgets?.maxToolCalls ?? 80;
  if (run.toolCalls > maxToolCalls) {
    const reason = "Tool call budget exceeded";
    await appendAudit(req.tenantId, { type: "tool.denied", runId: body.runId, tool: body.tool, reason });
    return res.status(403).json({ ok: false, deniedReason: reason } satisfies ToolInvokeResponse);
  }

  // Strict iteration budget
  const maxIterations = policy.budgets?.maxIterations ?? 5;
  const it = Number((body as any).meta?.iteration ?? 0);
  if (it > maxIterations) {
    const reason = "Iteration budget exceeded";
    await appendAudit(req.tenantId, { type: "tool.denied", runId: body.runId, tool: body.tool, reason });
    return res.status(403).json({ ok: false, deniedReason: reason } satisfies ToolInvokeResponse);
  }
  run.iterations = Math.max(run.iterations, it);

  const ruleCheck = enforceToolRules(policy, body.tool, body.input);
  if (!ruleCheck.ok) {
    await appendAudit(req.tenantId, { type: "tool.denied", runId: body.runId, tool: body.tool, reason: ruleCheck.reason });
    return res.status(403).json({ ok: false, deniedReason: ruleCheck.reason } satisfies ToolInvokeResponse);
  }

  await saveRun(req.tenantId, run);
  await appendAudit(req.tenantId, { type: "tool.invoked", runId: body.runId, tool: body.tool, input: body.input, meta: (body as any).meta ?? {} });

  res.json({ ok: true, output: { authorized: true } } satisfies ToolInvokeResponse);
});

const port = Number(process.env.PORT ?? 8081);

(async () => {
  if (dbEnabled()) {
    pool = getPool();
    await migrate(pool);
    log.info("policy-gate migrated Postgres schema");
  }
  app.listen(port, () => log.info({ port }, "policy-gate listening"));
})();
