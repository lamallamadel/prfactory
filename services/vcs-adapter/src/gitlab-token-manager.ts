import { dbEnabled, getPool, getToken, upsertToken } from "./db.js";
import { refreshGitLabAccessToken, computeExpiresAt } from "./gitlab-oauth.js";

let mem: { accessToken: string; refreshToken: string; expiresAt: string } | null = null;
let pool: any = null;

export async function initGitLabTokenStore() {
  if (!dbEnabled()) return;
  pool = getPool();
}

function isFresh(expiresAt?: string | null) {
  if (!expiresAt) return false;
  return new Date(expiresAt).getTime() - Date.now() > 60_000;
}

export async function getGitLabAccessToken() {
  const hasOAuth = !!process.env.PRF_GITLAB_OAUTH_CLIENT_ID;
  if (!hasOAuth) {
    const pat = process.env.PRF_GITLAB_TOKEN;
    if (!pat) throw new Error("Missing GitLab auth (set PRF_GITLAB_TOKEN or OAuth envs)");
    return { header: { "PRIVATE-TOKEN": pat }, forGitHttpsUserPass: { user: "oauth2", pass: pat } };
  }

  if (mem && isFresh(mem.expiresAt)) {
    return { header: { "Authorization": `Bearer ${mem.accessToken}` }, forGitHttpsUserPass: { user: "oauth2", pass: mem.accessToken } };
  }

  let row: any = null;
  if (dbEnabled() && pool) row = await getToken(pool, "gitlab");
  const refreshTok = row?.refresh_token ?? process.env.PRF_GITLAB_OAUTH_REFRESH_TOKEN;
  if (!refreshTok) throw new Error("No GitLab refresh token available");

  if (row?.access_token && isFresh(row?.expires_at)) {
    mem = { accessToken: row.access_token, refreshToken: refreshTok, expiresAt: row.expires_at };
    return { header: { "Authorization": `Bearer ${row.access_token}` }, forGitHttpsUserPass: { user: "oauth2", pass: row.access_token } };
  }

  const refreshed = await refreshGitLabAccessToken(refreshTok);
  if (!refreshed) throw new Error("GitLab OAuth refresh not configured");
  const expiresAt = computeExpiresAt(refreshed);
  mem = { accessToken: refreshed.accessToken, refreshToken: refreshed.refreshToken, expiresAt };

  if (dbEnabled() && pool) await upsertToken(pool, "gitlab", refreshed.accessToken, refreshed.refreshToken, expiresAt);

  return { header: { "Authorization": `Bearer ${refreshed.accessToken}` }, forGitHttpsUserPass: { user: "oauth2", pass: refreshed.accessToken } };
}
