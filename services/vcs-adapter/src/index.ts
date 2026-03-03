import express from "express";
import pino from "pino";
import fetch from "node-fetch";
import { z } from "zod";
import { cloneRepo, readFileSafe, listFiles, Provider } from "./git.js";
import { applyPatchAndCommit } from "./patch.js";
import { getGitHubAccessToken } from "./github-token-manager.js";
import { getGitLabAccessToken, initGitLabTokenStore } from "./gitlab-token-manager.js";
import { dbEnabled, getPool, migrate } from "./db.js";

const log = pino({ transport: { target: "pino-pretty" } });
const app = express();
app.use(express.json({ limit: "5mb" }));
app.use((req: any, res, next) => { const tid = req.header('x-tenant-id'); if (!tid) return res.status(401).json({ ok:false, error:'missing_tenant' }); (req as any).tenantId = tid; next(); });


const ProviderSchema = z.enum(["github", "gitlab"]);
const ALLOWED_HOSTS = (process.env.PRF_ALLOWED_HOSTS ?? "").split(",").map(s=>s.trim()).filter(Boolean);
const ALLOWED_REPOS = (process.env.PRF_ALLOWED_REPOS ?? "").split(",").map(s=>s.trim()).filter(Boolean);
const GITLAB_BASE_HOST = process.env.PRF_GITLAB_BASE_HOST ?? "gitlab.com";

function repoAllowed(repo: string) {
  if (!ALLOWED_REPOS.length) return true;
  return ALLOWED_REPOS.includes(repo);
}

function hostAllowed(host: string) {
  if (!ALLOWED_HOSTS.length) return true;
  return ALLOWED_HOSTS.includes(host);
}
function enforceHostAllowlist(provider: "github" | "gitlab") {
  if (provider === "github" && !hostAllowed("github.com")) throw new Error("Host github.com not allowed");
  if (provider === "gitlab" && !hostAllowed(GITLAB_BASE_HOST)) throw new Error(`Host ${GITLAB_BASE_HOST} not allowed`);
}

async function githubHeaders() {
  const tok = await getGitHubAccessToken();
  return { Authorization: `Bearer ${tok}`, Accept: "application/vnd.github+json" };
}
async function gitlabHeaders() {
  const gl = await getGitLabAccessToken();
  return { ...(gl.header as any) };
}

app.get("/healthz", async (_req, res) => res.json({ ok: true, db: dbEnabled() }));

const OpenPRSchema = z.object({
  provider: ProviderSchema,
  repo: z.string(),
  sourceBranch: z.string(),
  targetBranch: z.string(),
  title: z.string(),
  body: z.string(),
  draft: z.boolean().optional().default(false),
});

app.post("/v1/vcs/open-pr", async (req, res) => {
  const input = OpenPRSchema.parse(req.body);
  try {
    enforceHostAllowlist(input.provider);
    if (!repoAllowed(input.repo)) throw new Error(`Repo not allowed: ${input.repo}`);
    if (input.provider === "github") {
      const url = `https://api.github.com/repos/${input.repo}/pulls`;
      const r = await fetch(url, {
        method: "POST",
        headers: { ...(await githubHeaders()), "Content-Type": "application/json" },
        body: JSON.stringify({ title: input.title, head: input.sourceBranch, base: input.targetBranch, body: input.body, draft: input.draft })
      });
      const out = await r.json();
      if (!r.ok) return res.status(r.status).json({ ok: false, error: out });
      return res.json({ ok: true, prUrl: out.html_url, number: out.number });
    }

    const encoded = encodeURIComponent(input.repo);
    const url = `https://gitlab.com/api/v4/projects/${encoded}/merge_requests`;
    const r = await fetch(url, {
      method: "POST",
      headers: { ...(await gitlabHeaders()), "Content-Type": "application/json" },
      body: JSON.stringify({ source_branch: input.sourceBranch, target_branch: input.targetBranch, title: input.title, description: input.body })
    });
    const out = await r.json();
    if (!r.ok) return res.status(r.status).json({ ok: false, error: out });
    return res.json({ ok: true, prUrl: out.web_url, iid: out.iid });
  } catch (e: any) {
    log.error(e, "open-pr failed");
    res.status(400).json({ ok: false, error: e?.message ?? String(e) });
  }
});

const CommentSchema = z.object({
  provider: ProviderSchema,
  repo: z.string(),
  number: z.number().int().optional(),
  iid: z.number().int().optional(),
  body: z.string().min(1)
});

app.post("/v1/vcs/comment-pr", async (req, res) => {
  const input = CommentSchema.parse(req.body);
  try {
    enforceHostAllowlist(input.provider);
    if (!repoAllowed(input.repo)) throw new Error(`Repo not allowed: ${input.repo}`);
    if (input.provider === "github") {
      if (!input.number) return res.status(400).json({ ok: false, error: "number required for github" });
      const url = `https://api.github.com/repos/${input.repo}/issues/${input.number}/comments`;
      const r = await fetch(url, {
        method: "POST",
        headers: { ...(await githubHeaders()), "Content-Type": "application/json" },
        body: JSON.stringify({ body: input.body })
      });
      const out = await r.json();
      if (!r.ok) return res.status(r.status).json({ ok: false, error: out });
      return res.json({ ok: true, commentUrl: out.html_url });
    }

    if (!input.iid) return res.status(400).json({ ok: false, error: "iid required for gitlab" });
    const encoded = encodeURIComponent(input.repo);
    const url = `https://gitlab.com/api/v4/projects/${encoded}/merge_requests/${input.iid}/notes`;
    const r = await fetch(url, {
      method: "POST",
      headers: { ...(await gitlabHeaders()), "Content-Type": "application/json" },
      body: JSON.stringify({ body: input.body })
    });
    const out = await r.json();
    if (!r.ok) return res.status(r.status).json({ ok: false, error: out });
    return res.json({ ok: true, commentUrl: out.web_url });
  } catch (e: any) {
    log.error(e, "comment-pr failed");
    res.status(400).json({ ok: false, error: e?.message ?? String(e) });
  }
});

const RepoReadSchema = z.object({
  provider: ProviderSchema,
  repo: z.string(),
  ref: z.string(),
  op: z.enum(["listFiles", "readFile"]),
  path: z.string().optional(),
  maxBytes: z.number().optional()
});

app.post("/v1/vcs/repo-read", async (req, res) => {
  const input = RepoReadSchema.parse(req.body);
  try { enforceHostAllowlist(input.provider); if (!repoAllowed(input.repo)) throw new Error(`Repo not allowed: ${input.repo}`); } catch (e:any){ return res.status(403).json({ ok:false, error: e?.message ?? String(e)}); }
  const { repoDir, cleanup } = await cloneRepo(input.provider as Provider, input.repo, input.ref);
  try {
    if (input.op === "listFiles") return res.json({ ok: true, files: await listFiles(repoDir) });
    if (!input.path) return res.status(400).json({ ok: false, error: "path required" });
    return res.json({ ok: true, content: await readFileSafe(repoDir, input.path, input.maxBytes ?? 200000) });
  } finally {
    await cleanup();
  }
});

const RepoWriteSchema = z.object({
  provider: ProviderSchema,
  repo: z.string(),
  baseRef: z.string(),
  branch: z.string().regex(/^agent\/.+$/),
  commitMessage: z.string().min(1).max(120),
  patch: z.string().min(1)
});

app.post("/v1/vcs/repo-write", async (req, res) => {
  const input = RepoWriteSchema.parse(req.body);
  try { enforceHostAllowlist(input.provider); if (!repoAllowed(input.repo)) throw new Error(`Repo not allowed: ${input.repo}`); } catch (e:any){ return res.status(403).json({ ok:false, error: e?.message ?? String(e)}); }
  const { repoDir, cleanup, git } = await cloneRepo(input.provider as Provider, input.repo, input.baseRef);
  try {
    await git.checkoutLocalBranch(input.branch);
    const { commitSha, patchSha256 } = await applyPatchAndCommit(git, repoDir, input.patch, input.commitMessage);
    await git.push(["-u", "origin", input.branch, "--force"]);
    return res.json({ ok: true, branch: input.branch, commitSha, patchSha256 });
  } finally {
    await cleanup();
  }
});

app.get("/v1/vcs/meta", async (req, res) => {
  const provider = ProviderSchema.parse(req.query.provider);
  const repo = z.string().parse(req.query.repo);

  try {
    enforceHostAllowlist(provider);
    if (!repoAllowed(repo)) throw new Error(`Repo not allowed: ${repo}`);
    if (provider === "github") {
      const r = await fetch(`https://api.github.com/repos/${repo}`, { headers: await githubHeaders() });
      const out = await r.json();
      if (!r.ok) return res.status(r.status).json({ ok: false, error: out });
      return res.json({ ok: true, defaultBranch: out.default_branch });
    }
    const encoded = encodeURIComponent(repo);
    const r = await fetch(`https://gitlab.com/api/v4/projects/${encoded}`, { headers: await gitlabHeaders() });
    const out = await r.json();
    if (!r.ok) return res.status(r.status).json({ ok: false, error: out });
    return res.json({ ok: true, defaultBranch: out.default_branch });
  } catch (e: any) {
    return res.status(400).json({ ok: false, error: e?.message ?? String(e) });
  }
});

const port = Number(process.env.PORT ?? 8083);

(async () => {
  if (dbEnabled()) {
    const pool = getPool();
    await migrate(pool);
    log.info("vcs-adapter migrated oauth_tokens schema");
    await initGitLabTokenStore();
  }
  app.listen(port, () => log.info({ port }, "vcs-adapter listening"));
})();
