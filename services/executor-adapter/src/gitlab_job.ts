import { runK8sJobInline } from "./internal/k8s_inline.js";

export async function runGitlabJob(params: {
  tenantId: string;
  jobId: number;
  image: string | null;
  command: string;
  timeoutMinutes: number;
  env: Record<string,string>;
  services?: Array<{ name?: string; alias?: string } | string>;
  retry?: { max?: number; when?: string[] | string } | null;
  artifacts?: Array<{ paths?: string[]; when?: "on_success" | "on_failure" | "always"; expire_in?: string }>;
  cache?: { key: string; paths: string[]; policy?: "pull-push" | "pull" | "push"; archiveBase64?: string | null } | null;
}) {
  // V5: run as a single Kubernetes Job. Image defaults to node:20 for now.
  const image = params.image ?? "node:20";
  const name = `prf-gl-${params.jobId}`.toLowerCase();
  const out = await runK8sJobInline({
    tenantId: params.tenantId,
    name,
    image,
    command: params.command,
    timeoutMinutes: params.timeoutMinutes,
    env: params.env,
    artifacts: params.artifacts ?? [],
    cache: params.cache ?? null
  });
  return out;
}
