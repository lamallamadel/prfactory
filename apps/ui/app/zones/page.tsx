"use client";
import useSWR from "swr";
import { authedGet, jpost, CP } from "../lib/api";
import { getApiKey } from "../lib/auth";
import { useState } from "react";

export default function Zones() {
  const { data, mutate, error, isLoading } = useSWR(CP + "/v1/zones", authedGet);
  const [name, setName] = useState("pr-factory-default");
  const [policyText, setPolicyText] = useState(`{"identity":{"sessionTTLMinutes":30,"branchPrefix":"agent/"},"budgets":{"maxToolCalls":80,"maxIterations":5,"maxExecutorMinutes":60},"tooling":{"allow":[{"tool":"RepoRead","rules":{"denyPaths":["infra/prod/**","**/.env","**/secrets/**"]}},{"tool":"RepoWrite","rules":{"denyPaths":["infra/prod/**"],"maxPatchBytes":500000,"allowedBranchPattern":"^agent/.*$"}},{"tool":"RunGraph","rules":{"allowedTargets":["build","lint","format","unit","docs"],"maxTimeoutMinutes":90}},{"tool":"OpenPR","rules":{"targetBranches":["main","master","develop","release/*"],"enforceTemplate":true}},{"tool":"CommentPR"}],"deny":[{"tool":"ShellExec"},{"tool":"Deploy"},{"tool":"SecretsRead"}]}}`);
  async function createZone() {
    const policy = JSON.parse(policyText);
    await authedPost(CP + "/v1/zones", { name, policy });
    await mutate();
  }
  return (
    <main style={{ fontFamily: "ui-sans-serif", padding: 24, maxWidth: 980 }}>
      <h2 style={{ fontSize: 22 }}>Zones</h2>
      {error && <pre style={{ color: "crimson" }}>{String(error)}</pre>}
      {isLoading ? <p>Loading…</p> : (
        <ul>
          {(data?.zones ?? []).map((z: any) => <li key={z.id}><code>{z.id}</code> — {z.name}</li>)}
        </ul>
      )}
      <hr style={{ margin: "16px 0" }} />
      <h3>Create zone</h3>
      <div style={{ display: "grid", gap: 8 }}>
        <input value={name} onChange={e=>setName(e.target.value)} />
        <textarea value={policyText} onChange={e=>setPolicyText(e.target.value)} rows={10} style={{ fontFamily: "monospace" }} />
        <button onClick={createZone}>Create</button>
      </div>
    </main>
  );
}


const authedGet = async (url: string) => {
  const k = getApiKey();
  const r = await fetch(url, { cache: "no-store", headers: k ? { "x-api-key": k } : {} });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
};
const authedPost = async (url: string, body: any) => {
  const k = getApiKey();
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...(k ? { "x-api-key": k } : {}) }, body: JSON.stringify(body) });
  const t = await r.text();
  if (!r.ok) throw new Error(t);
  return JSON.parse(t);
};
