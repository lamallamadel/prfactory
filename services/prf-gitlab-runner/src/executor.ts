import fetch from "node-fetch";

/**
 * V5: Minimal GitLab CI execution on PR Factory executor-adapter.
 * Strategy: run a single shell command that reproduces GitLab script array.
 *
 * We map a GitLab job to a PRF RunGraph with targets=["gitlab_job"] and pass the script as payload.
 * The executor-adapter must support this special target (added in V5).
 */
export async function runOnPrfExecutor(params: {
  executorUrl: string;
  tenantId: string;
  jobId: number;
  repoUrl: string;
  ref: string;
  image?: string | null;
  script: string[];
  env: Record<string, string>;
  timeoutMinutes?: number;
  capabilityToken?: string | null; // optional future use
}) {
  const url = params.executorUrl.replace(/\/$/, "") + "/v1/run-gitlab-job";
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-tenant-id": params.tenantId },
    body: JSON.stringify({
      jobId: params.jobId,
      repoUrl: params.repoUrl,
      ref: params.ref,
      image: params.image ?? null,
      script: params.script,
      env: params.env,
      timeoutMinutes: params.timeoutMinutes ?? 60
    })
  });
  const t = await r.text();
  if (!r.ok) throw new Error(`executor failed: ${r.status} ${t}`);
  return JSON.parse(t);
}
