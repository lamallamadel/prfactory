import pg from "pg";

export type Plan = { id: string; name: string; runsPerMonth: number; execMinPerMonth: number; priceId?: string | null; meteredPriceId?: string | null };

export async function ensureDefaultPlans(pool: pg.Pool) {
  const defaults: Plan[] = [
    { id: "trial", name: "Trial", runsPerMonth: 50, execMinPerMonth: 300 },
    { id: "team", name: "Team", runsPerMonth: 500, execMinPerMonth: 5000 },
    { id: "enterprise", name: "Enterprise", runsPerMonth: 5000, execMinPerMonth: 50000 }
  ];
  for (const p of defaults) {
    await pool.query(
      "insert into plans(id,name,runs_per_month,executor_minutes_per_month,price_id,metered_price_id) values($1,$2,$3,$4,$5,$6) on conflict(id) do nothing",
      [p.id, p.name, p.runsPerMonth, p.execMinPerMonth, p.priceId ?? null, p.meteredPriceId ?? null]
    );
  }
}

export async function getPlan(pool: pg.Pool, id: string) {
  const q = await pool.query("select * from plans where id=$1", [id]);
  const r = q.rows[0];
  if (!r) return null;
  return {
    id: r.id,
    name: r.name,
    runsPerMonth: r.runs_per_month,
    execMinPerMonth: r.executor_minutes_per_month,
    priceId: r.price_id,
    meteredPriceId: r.metered_price_id
  } as Plan;
}
