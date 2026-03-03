import jwt from "jsonwebtoken";
import fetch from "node-fetch";

export type GitHubAppConfig = {
  appId: string;
  privateKeyPem: string;
  installationId: string;
};

/**
 * Create a GitHub App JWT (10 min max recommended by GitHub).
 */
export function createAppJwt(cfg: GitHubAppConfig) {
  const now = Math.floor(Date.now() / 1000);
  const payload = { iat: now - 10, exp: now + 9 * 60, iss: cfg.appId };
  return jwt.sign(payload, cfg.privateKeyPem, { algorithm: "RS256" });
}

/**
 * Exchange App JWT for an installation access token.
 */
export async function getInstallationToken(cfg: GitHubAppConfig) {
  const appJwt = createAppJwt(cfg);
  const url = `https://api.github.com/app/installations/${cfg.installationId}/access_tokens`;
  const r = await fetch(url, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${appJwt}`,
      "Accept": "application/vnd.github+json",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({})
  });
  const out: any = await r.json();
  if (!r.ok) throw new Error("GitHub App token error: " + JSON.stringify(out));
  return { token: out.token as string, expiresAt: out.expires_at as string };
}
