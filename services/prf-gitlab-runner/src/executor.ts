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
  gitlabUrl: string;
  jobToken: string;
  dependencyJobIds?: number[];
  repoUrl: string;
  ref: string;
  image?: string | null;
  script: string[];
  env: Record<string, string>;
  services?: Array<{ name?: string; alias?: string } | string>;
  retry?: { max?: number; when?: string[] | string };
  artifacts?: Array<{ paths?: string[]; when?: "on_success" | "on_failure" | "always"; expire_in?: string }>;
  cache?: { key: string; paths: string[]; policy?: "pull-push" | "pull" | "push"; archiveBase64?: string | null } | null;
  timeoutMinutes?: number;
  capabilityToken?: string | null; // optional future use
}) {
  const url = params.executorUrl.replace(/\/$/, "") + "/v1/run-gitlab-job";
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-tenant-id": params.tenantId },
    body: JSON.stringify({
      jobId: params.jobId,
      gitlabUrl: params.gitlabUrl,
      jobToken: params.jobToken,
      dependencyJobIds: params.dependencyJobIds ?? [],
      repoUrl: params.repoUrl,
      ref: params.ref,
      image: params.image ?? null,
      script: params.script,
      env: params.env,
      services: params.services ?? [],
      retry: params.retry ?? null,
      artifacts: params.artifacts ?? [],
      cache: params.cache ?? null,
      timeoutMinutes: params.timeoutMinutes ?? 60
    })
  });
  const t = await r.text();
  if (!r.ok) throw new Error(`executor failed: ${r.status} ${t}`);
  return JSON.parse(t);
}
