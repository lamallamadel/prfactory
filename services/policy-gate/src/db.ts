import pg from "pg";

export function dbEnabled() {
  return !!process.env.PRF_DB_URL;
}

export function getPool() {
  const url = process.env.PRF_DB_URL!;
  return new pg.Pool({ connectionString: url });
}

export async function migrate(pool: pg.Pool) {
  await pool.query(`
    create table if not exists zones (
      tenant_id text not null,
      id text primary key,
      name text not null,
      description text,
      policy jsonb not null,
      created_at timestamptz not null
    );
  `);

  await pool.query(`
    create table if not exists runs (
      tenant_id text not null,
      id text primary key,
      zone_id text not null,
      tool_calls int not null default 0,
      iterations int not null default 0,
      executor_minutes int not null default 0,
      capability text,
      created_at timestamptz not null default now()
    );
  `);

  await pool.query(`
    create table if not exists audit_events (
      tenant_id text not null,
      id bigserial primary key,
      run_id text,
      event_type text not null,
      payload jsonb not null,
      ts timestamptz not null,
      hash_prev text,
      hash text not null
    );
  `);
}
