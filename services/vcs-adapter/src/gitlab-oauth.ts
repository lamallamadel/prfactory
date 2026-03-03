import fetch from "node-fetch";

export type GitLabToken = {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  obtainedAt: number;
};

export function computeExpiresAt(tok: GitLabToken) {
  const ms = (tok.expiresIn - 60) * 1000;
  return new Date(tok.obtainedAt + ms).toISOString();
}

export async function refreshGitLabAccessToken(refreshToken?: string) {
  const base = process.env.PRF_GITLAB_BASE_URL ?? "https://gitlab.com";
  const cid = process.env.PRF_GITLAB_OAUTH_CLIENT_ID;
  const secret = process.env.PRF_GITLAB_OAUTH_CLIENT_SECRET;
  const refresh = refreshToken ?? process.env.PRF_GITLAB_OAUTH_REFRESH_TOKEN;
  if (!cid || !secret || !refresh) return null;

  const url = base.replace(/\/$/, "") + "/oauth/token";
  const params = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refresh,
    client_id: cid,
    client_secret: secret
  });

  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: params.toString()
  });
  const out: any = await r.json();
  if (!r.ok) throw new Error("GitLab OAuth refresh error: " + JSON.stringify(out));
  return {
    accessToken: out.access_token as string,
    refreshToken: out.refresh_token as string,
    expiresIn: out.expires_in as number,
    obtainedAt: Date.now()
  } as GitLabToken;
}
