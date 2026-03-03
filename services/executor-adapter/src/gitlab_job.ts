import { runK8sJobInline } from "./internal/k8s_inline.js";

export async function runGitlabJob(params: {
  tenantId: string;
  jobId: number;
  image: string | null;
  command: string;
  timeoutMinutes: number;
  env: Record<string,string>;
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
    env: params.env
  });
  return out;
}
