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
    create table if not exists intents (
      tenant_id text not null,
      id text primary key,
      repo text not null,
      ref text not null,
      zone_id text not null,
      spec jsonb not null,
      created_at timestamptz not null
    );
  `);

  await pool.query(`
    create table if not exists runs (
      tenant_id text not null,
      id text primary key,
      intent_id text not null,
      status text not null,
      pr_url text,
      last_error text,
      capability text,
      attempts int not null default 0,
      template_kind text,
      created_at timestamptz not null,
      updated_at timestamptz not null
    );
  `);

  await pool.query(`alter table runs add column if not exists intent_id text;`);
  await pool.query(`alter table runs add column if not exists status text;`);
  await pool.query(`alter table runs add column if not exists pr_url text;`);
  await pool.query(`alter table runs add column if not exists last_error text;`);
  await pool.query(`alter table runs add column if not exists capability text;`);
  await pool.query(`alter table runs add column if not exists attempts int not null default 0;`);
  await pool.query(`alter table runs add column if not exists created_at timestamptz;`);
  await pool.query(`alter table runs add column if not exists updated_at timestamptz;`);
  await pool.query(`alter table runs add column if not exists template_kind text;`);
  await pool.query(`
    do $$
    begin
      if exists (
        select 1
        from information_schema.columns
        where table_name = 'runs' and column_name = 'zone_id'
      ) then
        execute 'alter table runs alter column zone_id drop not null';
      end if;
    end $$;
  `);
  await pool.query(`create index if not exists intents_tenant_idx on intents(tenant_id);`);
  await pool.query(`create index if not exists runs_tenant_idx on runs(tenant_id);`);
}
