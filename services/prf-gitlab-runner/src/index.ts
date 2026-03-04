import pino from "pino";
import Redis from "ioredis";
import { z } from "zod";
import http from "http";
import { Counter, Histogram, Registry, collectDefaultMetrics } from "prom-client";
import { requestJob, createTraceStreamer, jobFailWithReason, jobSuccess, uploadArtifacts } from "./gitlab.js";
import { runOnPrfExecutor } from "./executor.js";
import { downloadCache, makeCacheClient, normalizeCacheEntry, uploadCache, type CacheConfig } from "./cache.js";

const log = pino({ transport: { target: "pino-pretty" } });

const cfg = z.object({
  GITLAB_URL: z.string().url(),
  GITLAB_RUNNER_TOKEN: z.string().min(8),
  PRF_EXECUTOR: z.string().default("http://executor-adapter:8083"),
  PRF_TENANT_ID: z.string().default("TEN_default"),
  PRF_REDIS_URL: z.string().default("redis://redis:6379"),
  PRF_TENANT_CONCURRENCY: z.coerce.number().int().min(1).default(3),
  POLL_INTERVAL_MS: z.coerce.number().int().min(500).default(2000),
  METRICS_PORT: z.coerce.number().int().min(1).max(65535).default(9108),
  PRF_RUNNER_ARTIFACT_EXPIRE_IN: z.string().default("7 days"),
  PRF_RUNNER_CACHE_ENABLED: z.string().optional(),
  PRF_RUNNER_CACHE_S3_ENDPOINT: z.string().optional(),
  PRF_RUNNER_CACHE_S3_REGION: z.string().default("us-east-1"),
  PRF_RUNNER_CACHE_S3_BUCKET: z.string().optional(),
  PRF_RUNNER_CACHE_S3_PREFIX: z.string().default("prf-cache"),
  PRF_RUNNER_CACHE_S3_ACCESS_KEY_ID: z.string().optional(),
  PRF_RUNNER_CACHE_S3_SECRET_ACCESS_KEY: z.string().optional(),
  PRF_RUNNER_CACHE_MAX_BYTES: z.coerce.number().int().min(1024).default(50 * 1024 * 1024)
}).parse(process.env);

const RedisCtor = (Redis as unknown as { default?: any }).default ?? (Redis as unknown as any);
const redis = new RedisCtor(cfg.PRF_REDIS_URL, { maxRetriesPerRequest: null });
const cacheCfg = buildCacheConfig();
const cacheClient = cacheCfg ? makeCacheClient(cacheCfg) : null;

const metrics = new Registry();
collectDefaultMetrics({ register: metrics });

const jobTotal = new Counter({
  name: "prf_gitlab_runner_jobs_total",
  help: "Total jobs handled by runner by result.",
  labelNames: ["result"],
  registers: [metrics]
});

const pollErrorTotal = new Counter({
  name: "prf_gitlab_runner_poll_errors_total",
  help: "Total polling errors.",
  registers: [metrics]
});

const queueWaitSeconds = new Histogram({
  name: "prf_gitlab_runner_queue_wait_seconds",
  help: "Time spent waiting for tenant semaphore.",
  buckets: [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 30],
  registers: [metrics]
});

const jobDurationSeconds = new Histogram({
  name: "prf_gitlab_runner_job_duration_seconds",
  help: "Duration of a runner job from pickup to final status call.",
  buckets: [0.5, 1, 2, 5, 10, 30, 60, 120, 300, 600, 1200],
  registers: [metrics]
});

http.createServer(async (req, res) => {
  if (req.url !== "/metrics") {
    res.statusCode = 404;
    res.end("not found");
    return;
  }
  res.setHeader("Content-Type", metrics.contentType);
  res.end(await metrics.metrics());
}).listen(cfg.METRICS_PORT, () => {
  log.info({ metricsPort: cfg.METRICS_PORT }, "metrics endpoint listening");
});

async function withSemaphore(tenantId: string, limit: number, fn: () => Promise<void>) {
  const key = `glsem:${tenantId}`;
  const ttlMs = 15 * 60_000;
  const startedAt = Date.now();
  for (let i=0; i<500; i++) {
    const n = await redis.incr(key);
    if (n === 1) await redis.pexpire(key, ttlMs);
    if (n <= limit) {
      queueWaitSeconds.observe((Date.now() - startedAt) / 1000);
      try { await fn(); }
      finally { await redis.decr(key); }
      return;
    }
    await redis.decr(key);
    await new Promise(r => setTimeout(r, 200));
  }
  throw new Error("gitlab_runner_semaphore_timeout");
}

function parseTimeoutMinutes(raw: unknown, fallback = 60) {
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) return Math.ceil(raw / 60);
  if (typeof raw !== "string" || !raw.trim()) return fallback;
  const s = raw.trim().toLowerCase();
  if (/^\d+$/.test(s)) return Math.ceil(Number(s) / 60);
  const h = /(\d+)\s*h/.exec(s)?.[1];
  const m = /(\d+)\s*m/.exec(s)?.[1];
  const total = (h ? Number(h) * 60 : 0) + (m ? Number(m) : 0);
  return total > 0 ? total : fallback;
}

function classifyFailure(err: unknown) {
  const msg = String(err ?? "");
  if (/timeout|timed out|deadline|stuck_or_timeout/i.test(msg)) {
    return { reason: "stuck_or_timeout_failure" as const, action: "Increase timeout or inspect long-running steps." };
  }
  if (/semaphore|runner|trace upload failed|jobs\/request failed|ECONN|ENOTFOUND|EAI_AGAIN/i.test(msg)) {
    return { reason: "runner_system_failure" as const, action: "Check runner, network, and GitLab API availability." };
  }
  return { reason: "script_failure" as const, action: "Inspect job script and repository state." };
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
      const repo = repoUrl.replace(/^https?:\/\/[^/]+\//, "").replace(/\.git$/, "");
      const ref = job.ref ?? "main";
      const script = (job.steps?.flatMap((s: any) => s.script ?? []) ?? job.script ?? []) as string[];
      const image = job.image?.name ?? null;
      const services = (job.services ?? []) as Array<{ name?: string; alias?: string } | string>;
      const retry = (job.retry ?? {}) as { max?: number; when?: string[] | string };
      const artifacts = (job.artifacts ?? []) as Array<{ paths?: string[]; when?: "on_success" | "on_failure" | "always"; expire_in?: string }>;
      const cache = normalizeCacheEntry((job as any).cache);
      const dependencyJobIds = (job.dependencies ?? []).map((d: any) => Number(d?.id)).filter((n: number) => Number.isFinite(n));
      const timeoutMinutes = parseTimeoutMinutes((job as any).timeout, 60);
      const tenantId = String(envFromJob(job.variables, "PRF_TENANT_ID") ?? cfg.PRF_TENANT_ID);
      const jobStartedAt = Date.now();

      const env: Record<string,string> = {};
      for (const v of (job.variables ?? [])) env[v.key] = v.value;

      log.info({ tenantId, jobId, repo, ref, image, timeoutMinutes, serviceCount: services.length }, "picked job");

      await withSemaphore(tenantId, cfg.PRF_TENANT_CONCURRENCY, async () => {
        const trace = createTraceStreamer(
          { baseUrl: cfg.GITLAB_URL, runnerToken: cfg.GITLAB_RUNNER_TOKEN },
          jobId,
          jobToken,
          { chunkBytes: 32 * 1024, maxRetries: 6, initialBackoffMs: 300 }
        );
        try {
          await trace.write("PRF runner: executing on PR Factory executor\n");
          let cacheArchiveBase64: string | undefined;
          if (cacheClient && cacheCfg && cache && cache.policy !== "push") {
            try {
              const pulled = await downloadCache(cacheClient, cacheCfg, tenantId, Number((job as any).project_id), cache.key);
              if (pulled.hit && pulled.archive) {
                cacheArchiveBase64 = pulled.archive.toString("base64");
                await trace.write(`\nPRF runner: cache_hit key=${cache.key} bytes=${pulled.archive.length}\n`);
              } else {
                await trace.write(`\nPRF runner: cache_miss key=${cache.key}\n`);
              }
            } catch (e: any) {
              await trace.write(`\nPRF runner: cache_pull_error key=${cache.key} reason=${String(e?.message ?? e)}\n`);
            }
          }
          const out = await runOnPrfExecutor({
            executorUrl: cfg.PRF_EXECUTOR,
            tenantId,
            jobId,
            gitlabUrl: cfg.GITLAB_URL,
            jobToken,
            dependencyJobIds,
            repoUrl,
            ref,
            image,
            script,
            env,
            services,
            retry,
            artifacts,
            cache: cache ? { ...cache, archiveBase64: cacheArchiveBase64 ?? null } : null,
            timeoutMinutes
          });

          const artifactSpec = artifactSpecForOutcome(artifacts, !!out.ok, cfg.PRF_RUNNER_ARTIFACT_EXPIRE_IN);
          if (artifactSpec.paths.length && out.artifactsArchiveBase64) {
            const archive = Buffer.from(String(out.artifactsArchiveBase64), "base64");
            const filename = String(out.artifactsFilename ?? "artifacts.tar.gz");
            await uploadArtifacts(
              { baseUrl: cfg.GITLAB_URL, runnerToken: cfg.GITLAB_RUNNER_TOKEN },
              jobId,
              jobToken,
              archive,
              filename,
              artifactSpec.expireIn
            );
            await trace.write(`\nPRF runner: artifacts uploaded (${filename}, ${archive.length} bytes)\n`);
          } else if (artifactSpec.paths.length) {
            await trace.write(`\nPRF runner: no matching artifacts found for paths (${artifactSpec.paths.join(", ")})\n`);
          }

          if (cacheClient && cacheCfg && cache && cache.policy !== "pull") {
            if (out.cacheArchiveBase64) {
              try {
                const archive = Buffer.from(String(out.cacheArchiveBase64), "base64");
                const stored = await uploadCache(cacheClient, cacheCfg, tenantId, Number((job as any).project_id), cache.key, archive);
                if (stored.uploaded) {
                  await trace.write(`\nPRF runner: cache_store key=${cache.key} bytes=${archive.length}\n`);
                } else {
                  await trace.write(`\nPRF runner: cache_store_skipped key=${cache.key} reason=${stored.skipped}\n`);
                }
              } catch (e: any) {
                await trace.write(`\nPRF runner: cache_store_error key=${cache.key} reason=${String(e?.message ?? e)}\n`);
              }
            } else {
              await trace.write(`\nPRF runner: cache_store_skipped key=${cache.key} reason=no_cache_payload\n`);
            }
          }

          if (out.ok) {
            await trace.write("\nPRF runner: success\n");
            await jobSuccess({ baseUrl: cfg.GITLAB_URL, runnerToken: cfg.GITLAB_RUNNER_TOKEN }, jobId, jobToken);
            jobTotal.inc({ result: "success" });
          } else {
            const failure = classifyFailure(out.error ?? "failed");
            await trace.write(`\nPRF runner: failed (${failure.reason})\nAction: ${failure.action}\n`);
            await jobFailWithReason(
              { baseUrl: cfg.GITLAB_URL, runnerToken: cfg.GITLAB_RUNNER_TOKEN },
              jobId,
              jobToken,
              failure.reason,
              String(out.error ?? "failed")
            );
            jobTotal.inc({ result: failure.reason });
          }
          jobDurationSeconds.observe((Date.now() - jobStartedAt) / 1000);
        } catch (e: any) {
          const failure = classifyFailure(e);
          log.error({ tenantId, jobId, repo, err: String(e), failureReason: failure.reason }, "job failed");
          try {
            await trace.write(`\nPRF runner error (${failure.reason}): ${String(e)}\nAction: ${failure.action}\n`);
            await jobFailWithReason(
              { baseUrl: cfg.GITLAB_URL, runnerToken: cfg.GITLAB_RUNNER_TOKEN },
              jobId,
              jobToken,
              failure.reason,
              String(e)
            );
            jobTotal.inc({ result: failure.reason });
          } catch {}
          jobDurationSeconds.observe((Date.now() - jobStartedAt) / 1000);
        }
      });
    } catch (e: any) {
      log.error({ err: String(e) }, "poll error");
      pollErrorTotal.inc();
      await new Promise(r => setTimeout(r, cfg.POLL_INTERVAL_MS));
    }
  }
}

function envFromJob(vars: Array<{ key: string; value: string }> | undefined, key: string) {
  if (!vars?.length) return undefined;
  return vars.find(v => v.key === key)?.value;
}

function artifactSpecForOutcome(
  artifacts: Array<{ paths?: string[]; when?: "on_success" | "on_failure" | "always"; expire_in?: string }> | undefined,
  ok: boolean,
  fallbackExpireIn: string
) {
  if (!artifacts?.length) return { paths: [] as string[], expireIn: undefined as string | undefined };
  const selected = artifacts.filter((a) => {
    if (!a.when || a.when === "on_success") return ok;
    if (a.when === "on_failure") return !ok;
    return a.when === "always";
  });
  const paths = Array.from(new Set(selected.flatMap(a => a.paths ?? []).filter(Boolean)));
  const expireIn = selected.find(a => a.expire_in)?.expire_in ?? fallbackExpireIn;
  return { paths, expireIn };
}

function buildCacheConfig(): CacheConfig | null {
  const enabled = ["1", "true", "yes", "on"].includes(String(cfg.PRF_RUNNER_CACHE_ENABLED ?? "").toLowerCase());
  if (!enabled) return null;
  if (!cfg.PRF_RUNNER_CACHE_S3_BUCKET || !cfg.PRF_RUNNER_CACHE_S3_ACCESS_KEY_ID || !cfg.PRF_RUNNER_CACHE_S3_SECRET_ACCESS_KEY) {
    log.warn("cache enabled but S3 config is incomplete; disabling cache");
    return null;
  }
  return {
    endpoint: cfg.PRF_RUNNER_CACHE_S3_ENDPOINT,
    region: cfg.PRF_RUNNER_CACHE_S3_REGION,
    bucket: cfg.PRF_RUNNER_CACHE_S3_BUCKET,
    prefix: cfg.PRF_RUNNER_CACHE_S3_PREFIX,
    accessKeyId: cfg.PRF_RUNNER_CACHE_S3_ACCESS_KEY_ID,
    secretAccessKey: cfg.PRF_RUNNER_CACHE_S3_SECRET_ACCESS_KEY,
    maxBytes: cfg.PRF_RUNNER_CACHE_MAX_BYTES
  };
}

loop().catch(e => { log.error(e, "runner crashed"); process.exit(1); });
