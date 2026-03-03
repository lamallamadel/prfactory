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
    create table if not exists oauth_tokens (
      provider text primary key,
      access_token text,
      refresh_token text,
      expires_at timestamptz
    );
  `);
}

export async function getToken(pool: pg.Pool, provider: string) {
  const q = await pool.query("select * from oauth_tokens where provider=$1", [provider]);
  return q.rows[0] ?? null;
}

export async function upsertToken(pool: pg.Pool, provider: string, accessToken: string, refreshToken: string | null, expiresAt: string | null) {
  await pool.query(
    "insert into oauth_tokens(provider,access_token,refresh_token,expires_at) values($1,$2,$3,$4) " +
    "on conflict(provider) do update set access_token=excluded.access_token, refresh_token=coalesce(excluded.refresh_token, oauth_tokens.refresh_token), expires_at=excluded.expires_at",
    [provider, accessToken, refreshToken, expiresAt]
  );
}
