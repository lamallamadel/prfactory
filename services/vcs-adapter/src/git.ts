import { simpleGit, SimpleGit } from "simple-git";
import { dir as tmpDir } from "tmp-promise";
import fs from "node:fs/promises";
import path from "node:path";
import { getGitHubAccessToken } from "./github-token-manager.js";
import { getGitLabAccessToken } from "./gitlab-token-manager.js";

export type Provider = "github" | "gitlab";

export function httpsUrl(provider: Provider, repo: string) {
  if (provider === "github") return `https://github.com/${repo}.git`;
  const base = process.env.PRF_GITLAB_BASE_URL ?? "https://gitlab.com";
  return `${base}/${repo}.git`;
}

async function tokenizedUrl(provider: Provider, repo: string) {
  const baseUrl = httpsUrl(provider, repo);
  if (provider === "github") {
    const tok = await getGitHubAccessToken();
    return baseUrl.replace("https://", `https://x-access-token:${encodeURIComponent(tok)}@`);
  }
  const gl = await getGitLabAccessToken();
  const tok = gl.forGitHttpsUserPass.pass;
  return baseUrl.replace("https://", `https://oauth2:${encodeURIComponent(tok)}@`);
}

export async function cloneRepo(provider: Provider, repo: string, ref: string) {
  const t = await tmpDir({ unsafeCleanup: true });
  const repoDir = t.path;
  const url = await tokenizedUrl(provider, repo);

  const git = simpleGit();
  await git.clone(url, repoDir, ["--depth", "1", "--no-single-branch"]);
  const g = simpleGit(repoDir);
  await g.fetch(["--all", "--tags"]);
  await g.checkout(ref).catch(async () => {
    await g.checkout(["-b", ref, `origin/${ref}`]);
  });

  return { repoDir, cleanup: t.cleanup, git: g as SimpleGit };
}

export async function readFileSafe(repoDir: string, relPath: string, maxBytes = 200_000) {
  const full = path.join(repoDir, relPath);
  const st = await fs.stat(full);
  if (!st.isFile()) throw new Error("Not a file");
  if (st.size > maxBytes) throw new Error("File too large");
  return fs.readFile(full, "utf-8");
}

export async function listFiles(repoDir: string) {
  const out: string[] = [];
  async function walk(p: string) {
    const entries = await fs.readdir(p, { withFileTypes: true });
    for (const e of entries) {
      if (e.name === ".git") continue;
      const fp = path.join(p, e.name);
      const rel = path.relative(repoDir, fp);
      if (e.isDirectory()) await walk(fp);
      else out.push(rel);
    }
  }
  await walk(repoDir);
  return out;
}
