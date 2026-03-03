import { execSync } from "child_process";

/**
 * V5 minimal: uses kubectl to run a short-lived job.
 * In production replace with Kubernetes API client (client-node).
 */
export async function runK8sJobInline(params: {
  tenantId: string;
  name: string;
  image: string;
  command: string;
  timeoutMinutes: number;
  env: Record<string,string>;
}) {
  const ns = process.env.PRF_K8S_NAMESPACE_PREFIX ? `${process.env.PRF_K8S_NAMESPACE_PREFIX}-${params.tenantId}` : (process.env.PRF_K8S_NAMESPACE ?? "default");
  const envArgs = Object.entries(params.env ?? {}).map(([k,v]) => `--env=${k}=${shell(v)}`).join(" ");
  const cmd = [
    `kubectl -n ${ns} delete job ${params.name} --ignore-not-found=true`,
    `kubectl -n ${ns} create job ${params.name} --image=${params.image} ${envArgs} -- /bin/sh -lc ${shell(params.command)}`,
    `kubectl -n ${ns} wait --for=condition=complete job/${params.name} --timeout=${params.timeoutMinutes}m`,
    `kubectl -n ${ns} logs job/${params.name} --all-containers=true`
  ].join(" && ");
  try {
    const logs = execSync(cmd, { stdio: ["ignore","pipe","pipe"] }).toString("utf-8");
    return { ok: true, logs };
  } catch (e:any) {
    const out = (e.stdout?.toString?.() ?? "") + "\n" + (e.stderr?.toString?.() ?? "");
    return { ok: false, error: "k8s_job_failed", logs: out };
  }
}

function shell(s: string) {
  // basic single-quote escaping
  return "'" + String(s).replace(/'/g, "'\''") + "'";
}
