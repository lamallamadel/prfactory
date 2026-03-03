import pino from "pino";
import Redis from "ioredis";
import { z } from "zod";
import { requestJob, appendTrace, jobFail, jobSuccess } from "./gitlab.js";
import { runOnPrfExecutor } from "./executor.js";

const log = pino({ transport: { target: "pino-pretty" } });

const cfg = z.object({
  GITLAB_URL: z.string().url(),
  GITLAB_RUNNER_TOKEN: z.string().min(8),
  PRF_EXECUTOR: z.string().default("http://executor-adapter:8083"),
  PRF_TENANT_ID: z.string().default("TEN_default"),
  PRF_REDIS_URL: z.string().default("redis://redis:6379"),
  PRF_TENANT_CONCURRENCY: z.coerce.number().int().min(1).default(3),
  POLL_INTERVAL_MS: z.coerce.number().int().min(500).default(2000)
}).parse(process.env);

const redis = new Redis(cfg.PRF_REDIS_URL, { maxRetriesPerRequest: null });

async function withSemaphore(tenantId: string, limit: number, fn: () => Promise<void>) {
  const key = `glsem:${tenantId}`;
  const ttlMs = 15 * 60_000;
  for (let i=0; i<500; i++) {
    const n = await redis.incr(key);
    if (n === 1) await redis.pexpire(key, ttlMs);
    if (n <= limit) {
      try { await fn(); }
      finally { await redis.decr(key); }
      return;
    }
    await redis.decr(key);
    await new Promise(r => setTimeout(r, 200));
  }
  throw new Error("gitlab_runner_semaphore_timeout");
}

async function loop() {
  while (true) {
    try {
      const job = await requestJob({ baseUrl: cfg.GITLAB_URL, runnerToken: cfg.GITLAB_RUNNER_TOKEN });
      if (!job) {
        await new Promise(r => setTimeout(r, cfg.POLL_INTERVAL_MS));
        continue;
      }

      const jobId = job.id as number;
      const jobToken = job.token as string;
      const repoUrl = job.repository?.url ?? job.repo_url ?? job.git_info?.repo_url ?? "";
      const ref = job.ref ?? "main";
      const script = (job.steps?.flatMap((s: any) => s.script ?? []) ?? job.script ?? []) as string[];
      const image = job.image?.name ?? null;

      const env: Record<string,string> = {};
      for (const v of (job.variables ?? [])) env[v.key] = v.value;

      log.info({ jobId, ref, image }, "picked job");

      await withSemaphore(cfg.PRF_TENANT_ID, cfg.PRF_TENANT_CONCURRENCY, async () => {
        try {
          await appendTrace({ baseUrl: cfg.GITLAB_URL, runnerToken: cfg.GITLAB_RUNNER_TOKEN }, jobId, jobToken, "PRF runner: executing on PR Factory executor\n");
          const out = await runOnPrfExecutor({
            executorUrl: cfg.PRF_EXECUTOR,
            tenantId: cfg.PRF_TENANT_ID,
            jobId,
            repoUrl,
            ref,
            image,
            script,
            env,
            timeoutMinutes: 60
          });

          if (out.ok) {
            await appendTrace({ baseUrl: cfg.GITLAB_URL, runnerToken: cfg.GITLAB_RUNNER_TOKEN }, jobId, jobToken, "\nPRF runner: success\n");
            await jobSuccess({ baseUrl: cfg.GITLAB_URL, runnerToken: cfg.GITLAB_RUNNER_TOKEN }, jobId, jobToken);
          } else {
            await appendTrace({ baseUrl: cfg.GITLAB_URL, runnerToken: cfg.GITLAB_RUNNER_TOKEN }, jobId, jobToken, "\nPRF runner: failed\n");
            await jobFail({ baseUrl: cfg.GITLAB_URL, runnerToken: cfg.GITLAB_RUNNER_TOKEN }, jobId, jobToken, out.error ?? "failed");
          }
        } catch (e: any) {
          log.error({ jobId, err: String(e) }, "job failed");
          try {
            await appendTrace({ baseUrl: cfg.GITLAB_URL, runnerToken: cfg.GITLAB_RUNNER_TOKEN }, jobId, jobToken, `\nPRF runner error: ${String(e)}\n`);
            await jobFail({ baseUrl: cfg.GITLAB_URL, runnerToken: cfg.GITLAB_RUNNER_TOKEN }, jobId, jobToken, String(e));
          } catch {}
        }
      });
    } catch (e: any) {
      log.error({ err: String(e) }, "poll error");
      await new Promise(r => setTimeout(r, cfg.POLL_INTERVAL_MS));
    }
  }
}

loop().catch(e => { log.error(e, "runner crashed"); process.exit(1); });
