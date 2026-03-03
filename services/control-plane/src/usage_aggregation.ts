import pg from "pg";

export async function aggregateDaily(pool: pg.Pool, tenantId: string, day: string) {
  // day is YYYY-MM-DD UTC
  const start = day + "T00:00:00Z";
  const end = day + "T23:59:59Z";
  const q = await pool.query(
    "select event_type, coalesce(sum(quantity),0)::int as total from usage_events where tenant_id=$1 and occurred_at >= $2::timestamptz and occurred_at <= $3::timestamptz group by event_type",
    [tenantId, start, end]
  );
  for (const r of q.rows) {
    await pool.query(
      "insert into usage_daily(tenant_id, day, event_type, total) values($1,$2,$3,$4) on conflict(tenant_id,day,event_type) do update set total=excluded.total",
      [tenantId, day, r.event_type, r.total]
    );
  }
  return { ok: true, rows: q.rows };
}

export async function getDaily(pool: pg.Pool, tenantId: string, day: string) {
  const q = await pool.query("select event_type, total from usage_daily where tenant_id=$1 and day=$2::date order by event_type", [tenantId, day]);
  return q.rows;
}
