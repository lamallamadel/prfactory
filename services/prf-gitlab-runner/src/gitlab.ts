import fetch from "node-fetch";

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
  steps?: Array<any>;
  artifacts?: Array<any>;
  script?: string[];
};

export async function requestJob(cfg: GitLabConfig) {
  const url = cfg.baseUrl.replace(/\/$/, "") + "/api/v4/jobs/request";
  const r = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "User-Agent": cfg.userAgent ?? "prf-gitlab-runner/5.0",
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

export async function jobSuccess(cfg: GitLabConfig, jobId: number, jobToken: string) {
  const url = cfg.baseUrl.replace(/\/$/, "") + `/api/v4/jobs/${jobId}`;
  const r = await fetch(url, { method: "PUT", headers: { "JOB-TOKEN": jobToken, "Content-Type": "application/json" }, body: JSON.stringify({ state: "success" }) });
  if (!r.ok) throw new Error(`job success failed: ${r.status} ${await r.text()}`);
}

export async function jobFail(cfg: GitLabConfig, jobId: number, jobToken: string, reason?: string) {
  const url = cfg.baseUrl.replace(/\/$/, "") + `/api/v4/jobs/${jobId}`;
  const r = await fetch(url, { method: "PUT", headers: { "JOB-TOKEN": jobToken, "Content-Type": "application/json" }, body: JSON.stringify({ state: "failed", failure_reason: "script_failure", trace: reason ?? "" }) });
  if (!r.ok) throw new Error(`job fail failed: ${r.status} ${await r.text()}`);
}
