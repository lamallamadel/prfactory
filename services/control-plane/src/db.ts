import pg from "pg";

export function getPool() {
  const url = process.env.PRF_DB_URL;
  if (!url) throw new Error("Missing PRF_DB_URL");
  return new pg.Pool({ connectionString: url });
}

export async function migrate(pool: pg.Pool) {
  await pool.query(`
    create table if not exists tenants (
      id text primary key,
      name text not null,
      created_at timestamptz not null default now()
    );
  `);

  await pool.query(`
    create table if not exists users (
      id text primary key,
      tenant_id text not null,
      email text not null,
      role text not null default 'admin',
      password_hash text,
      created_at timestamptz not null default now()
    );
  `);

  await pool.query(`
    create table if not exists api_keys (
      key_hash text primary key,
      tenant_id text not null,
      name text not null,
      role text not null default 'admin',
      created_at timestamptz not null default now(),
      revoked_at timestamptz
    );
  `);

  await pool.query(`
    create table if not exists plans (
      id text primary key,
      name text not null,
      runs_per_month int not null,
      executor_minutes_per_month int not null,
      price_id text,
      metered_price_id text,
      created_at timestamptz not null default now()
    );
  `);

  await pool.query(`
    create table if not exists subscriptions (
      tenant_id text primary key,
      plan text not null default 'trial',
      status text not null default 'active',
      stripe_customer_id text,
      stripe_subscription_id text,
      current_period_end timestamptz,
      updated_at timestamptz not null default now()
    );
  `);

  await pool.query(`
    create table if not exists tenant_limits (
      tenant_id text primary key,
      runs_per_month int not null,
      executor_minutes_per_month int not null,
      updated_at timestamptz not null default now()
    );
  `);

  await pool.query(`
    create table if not exists usage_events (
      id bigserial primary key,
      tenant_id text not null,
      event_type text not null,
      quantity int not null,
      run_id text,
      repo text,
      occurred_at timestamptz not null default now()
    );
  `);

  await pool.query(`
    create table if not exists usage_daily (
      tenant_id text not null,
      day date not null,
      event_type text not null,
      total int not null,
      primary key (tenant_id, day, event_type)
    );
  `);

  await pool.query(`
    create table if not exists stripe_events (
      id text primary key,
      tenant_id text not null,
      type text not null,
      payload jsonb not null,
      created_at timestamptz not null default now()
    );
  `);

  await pool.query(`
    create table if not exists webhook_events (
      idempotency_key text primary key,
      tenant_id text not null,
      provider text not null,
      provider_event text,
      repo text,
      ref text,
      payload jsonb not null,
      received_at timestamptz not null default now()
    );
  `);

  await pool.query(`
    create table if not exists webhook_dispatches (
      tenant_id text not null,
      idempotency_key text not null,
      rule_id bigint not null,
      created_at timestamptz not null default now(),
      primary key (tenant_id, idempotency_key, rule_id)
    );
  `);

  await pool.query(`
    create table if not exists webhook_rules (
      id bigserial primary key,
      tenant_id text not null,
      provider text not null,
      event_type text not null,
      repo_pattern text not null default '*',
      intent_kind text not null default 'BackendApiIntent',
      intent_spec jsonb not null default '{}'::jsonb,
      enabled boolean not null default true,
      created_at timestamptz not null default now()
    );
  `);

  await pool.query(`alter table webhook_events add column if not exists provider_event text;`);
  await pool.query(`alter table webhook_events add column if not exists repo text;`);
  await pool.query(`alter table webhook_events add column if not exists ref text;`);
  await pool.query(`alter table webhook_rules add column if not exists intent_kind text not null default 'BackendApiIntent';`);
  await pool.query(`alter table webhook_rules add column if not exists intent_spec jsonb not null default '{}'::jsonb;`);
}
