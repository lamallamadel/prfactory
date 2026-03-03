import pg from "pg";

function monthWindow() {
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth()+1, 1, 0, 0, 0));
  return { start: start.toISOString(), end: end.toISOString() };
}

export async function getTenantLimits(pool: pg.Pool, tenantId: string) {
  const q = await pool.query("select * from tenant_limits where tenant_id=$1", [tenantId]);
  const r = q.rows[0];
  if (r) return { runsPerMonth: r.runs_per_month as number, execMinPerMonth: r.executor_minutes_per_month as number };

  const s = await pool.query("select plan from subscriptions where tenant_id=$1", [tenantId]);
  const planId = s.rows[0]?.plan ?? "trial";
  const p = await pool.query("select runs_per_month, executor_minutes_per_month from plans where id=$1", [planId]);
  const pr = p.rows[0];
  if (!pr) return { runsPerMonth: 50, execMinPerMonth: 300 };
  return { runsPerMonth: pr.runs_per_month as number, execMinPerMonth: pr.executor_minutes_per_month as number };
}

export async function getTenantUsageThisMonth(pool: pg.Pool, tenantId: string) {
  const { start, end } = monthWindow();
  const q = await pool.query(
    "select event_type, coalesce(sum(quantity),0)::int as total from usage_events where tenant_id=$1 and occurred_at >= $2::timestamptz and occurred_at < $3::timestamptz group by event_type",
    [tenantId, start, end]
  );
  const map: Record<string, number> = {};
  for (const r of q.rows) map[r.event_type] = Number(r.total);
  return { window: { start, end }, runsStarted: map["run_started"] ?? 0, execMinutes: map["executor_minute"] ?? 0 };
}

export async function enforceQuotaOrThrow(pool: pg.Pool, tenantId: string, add: { runs?: number; execMinutes?: number }) {
  const lim = await getTenantLimits(pool, tenantId);
  const use = await getTenantUsageThisMonth(pool, tenantId);
  const runs = use.runsStarted + (add.runs ?? 0);
  const exec = use.execMinutes + (add.execMinutes ?? 0);
  if (runs > lim.runsPerMonth) return { ok: false, error: "runs_quota_exceeded", limits: lim, usage: use };
  if (exec > lim.execMinPerMonth) return { ok: false, error: "executor_minutes_quota_exceeded", limits: lim, usage: use };
  return { ok: true, limits: lim, usage: use };
}
