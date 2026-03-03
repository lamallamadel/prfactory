import crypto from "crypto";
import pg from "pg";

export function hashKey(apiKey: string) {
  return crypto.createHash("sha256").update(apiKey).digest("hex");
}

export async function resolveTenantFromApiKey(pool: pg.Pool, apiKey: string) {
  const keyHash = hashKey(apiKey);
  const q = await pool.query(
    "select tenant_id, role, revoked_at from api_keys where key_hash=$1",
    [keyHash]
  );
  const row = q.rows[0];
  if (!row) return null;
  if (row.revoked_at) return null;
  return { tenantId: row.tenant_id as string, role: row.role as string };
}

export function generateApiKey() {
  // random 32 bytes, base64url
  const raw = crypto.randomBytes(32);
  return raw.toString("base64url");
}
