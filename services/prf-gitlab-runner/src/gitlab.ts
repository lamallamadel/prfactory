import fetch, { Blob, FormData } from "node-fetch";
import crypto from "crypto";

export type GitLabConfig = {
  baseUrl: string;           // e.g. https://gitlab.com
  runnerToken: string;       // runner registration token (project/group/instance runner token)
  userAgent?: string;
};

export type JobRequest = {
  id: number;
  token: string;            // job token
  stage: string;
  name: string;
  ref: string;
  project_id: number;
  project_name?: string;
  repository?: { url: string };
  variables?: Array<{ key: string; value: string }>;
  image?: { name: string };
  services?: Array<{ name?: string; alias?: string } | string>;
  timeout?: string | number;
  retry?: { max?: number; when?: string[] | string };
  dependencies?: Array<{ id: number; artifacts_file?: { filename?: string } }>;
  steps?: Array<any>;
  artifacts?: Array<{
    paths?: string[];
    when?: "on_success" | "on_failure" | "always";
    expire_in?: string;
  }>;
  cache?: Array<{
    key?: string | { prefix?: string };
    paths?: string[];
    policy?: "pull-push" | "pull" | "push";
  }>;
  script?: string[];
};

export async function requestJob(cfg: GitLabConfig) {
  const url = cfg.baseUrl.replace(/\/$/, "") + "/api/v4/jobs/request";
  const r = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "User-Agent": cfg.userAgent ?? "prf-gitlab-runner/5.1",
    },
    body: JSON.stringify({ token: cfg.runnerToken })
  });
  if (r.status === 204) return null;
  const t = await r.text();
  if (!r.ok) throw new Error(`jobs/request failed: ${r.status} ${t}`);
  return JSON.parse(t) as any;
}

export async function appendTrace(cfg: GitLabConfig, jobId: number, jobToken: string, chunk: string) {
  const url = cfg.baseUrl.replace(/\/$/, "") + `/api/v4/jobs/${jobId}/trace`;
  const r = await fetch(url, {
    method: "PATCH",
    headers: { "JOB-TOKEN": jobToken, "Content-Type": "text/plain" },
    body: chunk
  });
  if (!r.ok) {
    const t = await r.text();
    throw new Error(`trace patch failed: ${r.status} ${t}`);
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryable(status: number) {
  return status === 408 || status === 425 || status === 429 || (status >= 500 && status <= 599);
}

function withJitter(ms: number) {
  const jitter = Math.floor(Math.random() * Math.max(1, Math.floor(ms * 0.2)));
  return ms + jitter;
}

export type TraceOptions = {
  chunkBytes?: number;
  maxRetries?: number;
  initialBackoffMs?: number;
};

/**
 * Trace streamer with:
 * - chunked upload to avoid oversized PATCH payloads
 * - retry/backoff for transient failures
 * - local idempotence guard per sequence number
 */
export function createTraceStreamer(
  cfg: GitLabConfig,
  jobId: number,
  jobToken: string,
  options?: TraceOptions
) {
  const chunkBytes = Math.max(1024, options?.chunkBytes ?? 32 * 1024);
  const maxRetries = Math.max(0, options?.maxRetries ?? 6);
  const initialBackoffMs = Math.max(100, options?.initialBackoffMs ?? 300);
  const uploadedSeq = new Set<number>();
  let seq = 0;

  async function uploadChunk(payload: string) {
    const currentSeq = seq++;
    if (uploadedSeq.has(currentSeq)) return;

    let attempt = 0;
    let backoffMs = initialBackoffMs;
    const fingerprint = crypto.createHash("sha256").update(payload).digest("hex").slice(0, 12);

    while (true) {
      try {
        await appendTrace(cfg, jobId, jobToken, payload);
        uploadedSeq.add(currentSeq);
        return;
      } catch (e: any) {
        const msg = String(e?.message ?? e ?? "");
        // Keep behavior conservative: retry only clearly transient failures.
        const statusMatch = msg.match(/trace patch failed: (\d{3})/);
        const status = statusMatch ? Number(statusMatch[1]) : 0;
        const transient = status ? isRetryable(status) : /ECONNRESET|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|socket hang up/i.test(msg);
        if (!transient || attempt >= maxRetries) {
          throw new Error(
            `trace upload failed seq=${currentSeq} hash=${fingerprint} attempt=${attempt} reason=${msg}`
          );
        }
        await sleep(withJitter(backoffMs));
        backoffMs = Math.min(backoffMs * 2, 10_000);
        attempt++;
      }
    }
  }

  async function write(text: string) {
    if (!text) return;
    const buf = Buffer.from(text, "utf8");
    for (let i = 0; i < buf.length; i += chunkBytes) {
      const chunk = buf.subarray(i, i + chunkBytes).toString("utf8");
      await uploadChunk(chunk);
    }
  }

  return { write };
}

export async function jobSuccess(cfg: GitLabConfig, jobId: number, jobToken: string) {
  const url = cfg.baseUrl.replace(/\/$/, "") + `/api/v4/jobs/${jobId}`;
  const r = await fetch(url, { method: "PUT", headers: { "JOB-TOKEN": jobToken, "Content-Type": "application/json" }, body: JSON.stringify({ state: "success" }) });
  if (!r.ok) throw new Error(`job success failed: ${r.status} ${await r.text()}`);
}

export async function jobFail(cfg: GitLabConfig, jobId: number, jobToken: string, reason?: string) {
  const url = cfg.baseUrl.replace(/\/$/, "") + `/api/v4/jobs/${jobId}`;
  const r = await fetch(url, {
    method: "PUT",
    headers: { "JOB-TOKEN": jobToken, "Content-Type": "application/json" },
    body: JSON.stringify({
      state: "failed",
      failure_reason: "script_failure",
      trace: reason ?? ""
    })
  });
  if (!r.ok) throw new Error(`job fail failed: ${r.status} ${await r.text()}`);
}

export async function jobFailWithReason(
  cfg: GitLabConfig,
  jobId: number,
  jobToken: string,
  failureReason: "script_failure" | "runner_system_failure" | "stuck_or_timeout_failure",
  reason?: string
) {
  const url = cfg.baseUrl.replace(/\/$/, "") + `/api/v4/jobs/${jobId}`;
  const r = await fetch(url, {
    method: "PUT",
    headers: { "JOB-TOKEN": jobToken, "Content-Type": "application/json" },
    body: JSON.stringify({
      state: "failed",
      failure_reason: failureReason,
      trace: reason ?? ""
    })
  });
  if (!r.ok) throw new Error(`job fail failed: ${r.status} ${await r.text()}`);
}

export async function uploadArtifacts(
  cfg: GitLabConfig,
  jobId: number,
  jobToken: string,
  archive: Buffer,
  filename: string,
  expireIn?: string
) {
  const base = cfg.baseUrl.replace(/\/$/, "");
  const q = expireIn ? `?expire_in=${encodeURIComponent(expireIn)}` : "";
  const url = `${base}/api/v4/jobs/${jobId}/artifacts${q}`;
  const form = new FormData();
  const ab = archive.buffer.slice(archive.byteOffset, archive.byteOffset + archive.byteLength) as ArrayBuffer;
  form.set("file", new Blob([ab], { type: "application/gzip" }), filename);
  const r = await fetch(url, { method: "POST", headers: { "JOB-TOKEN": jobToken }, body: form as any });
  if (!r.ok) throw new Error(`artifacts upload failed: ${r.status} ${await r.text()}`);
}

export async function downloadArtifacts(
  cfg: GitLabConfig,
  jobId: number,
  jobToken: string
) {
  const url = cfg.baseUrl.replace(/\/$/, "") + `/api/v4/jobs/${jobId}/artifacts`;
  const r = await fetch(url, { method: "GET", headers: { "JOB-TOKEN": jobToken } });
  if (!r.ok) throw new Error(`artifacts download failed: ${r.status} ${await r.text()}`);
  return Buffer.from(await r.arrayBuffer());
}
