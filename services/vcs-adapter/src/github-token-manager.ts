import fs from "node:fs";
import { getInstallationToken } from "./github-app.js";

let cached: { token: string; expiresAt: string } | null = null;

function readPrivateKeyPem() {
  const file = process.env.PRF_GITHUB_APP_PRIVATE_KEY_FILE;
  if (file && fs.existsSync(file)) return fs.readFileSync(file, "utf-8");
  return process.env.PRF_GITHUB_APP_PRIVATE_KEY;
}

export async function getGitHubAccessToken() {
  const appId = process.env.PRF_GITHUB_APP_ID;
  const pk = readPrivateKeyPem();
  const inst = process.env.PRF_GITHUB_APP_INSTALLATION_ID;

  if (appId && pk && inst) {
    if (cached && new Date(cached.expiresAt).getTime() - Date.now() > 60_000) return cached.token;
    const { token, expiresAt } = await getInstallationToken({ appId, privateKeyPem: pk, installationId: inst });
    cached = { token, expiresAt };
    return token;
  }

  const pat = process.env.PRF_GITHUB_TOKEN;
  if (!pat) throw new Error("Missing GitHub auth (set PRF_GITHUB_TOKEN or GitHub App envs)");
  return pat;
}
