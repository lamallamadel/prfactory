"use client";
import useSWR from "swr";
import { authedGet, jpost, CP } from "../lib/api";
import { getApiKey } from "../lib/auth";
import { useState } from "react";

export default function Intents() {
  const { data, mutate } = useSWR(CP + "/v1/intents", authedGet);
  const [repo, setRepo] = useState("org/repo");
  const [ref, setRef] = useState("main");
  const [zoneId, setZoneId] = useState("ZONE_"); // paste from Zones page
  const [specText, setSpecText] = useState(`{"apiVersion":"agentic.sdlc/v1","kind":"BackendApiIntent","metadata":{"title":"Add GET /v1/hello","labels":["backend-api"],"vcs":"github"},"intent":{"stack":{"language":"auto"},"endpoint":{"method":"GET","path":"/v1/hello","responseExample":{"message":"hello"}},"openapiHint":true}}`);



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

  async function createIntent() {
    const spec = JSON.parse(specText);
    const out = await authedPost(CP + "/v1/intents", { repo, ref, zoneId, spec });
    await mutate();
    alert("Created intent: " + out.id);
  }

  return (
    <main style={{ fontFamily: "ui-sans-serif", padding: 24, maxWidth: 980 }}>
      <h2 style={{ fontSize: 22 }}>Intents</h2>
      <ul>
        {(data?.intents ?? []).map((i: any) => <li key={i.id}><code>{i.id}</code> — {i.repo}@{i.ref}</li>)}
      </ul>
      <hr style={{ margin: "16px 0" }} />
      <h3>Create intent</h3>
      <div style={{ display: "grid", gap: 8 }}>
        <label>Repo <input value={repo} onChange={e=>setRepo(e.target.value)} /></label>
        <label>Ref <input value={ref} onChange={e=>setRef(e.target.value)} /></label>
        <label>ZoneId <input value={zoneId} onChange={e=>setZoneId(e.target.value)} /></label>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
  <button type="button" onClick={() => setSpecText(`{"apiVersion":"agentic.sdlc/v1","kind":"BackendApiIntent","metadata":{"title":"Add GET /v1/hello","labels":["backend-api"],"vcs":"github"},"intent":{"stack":{"language":"auto"},"endpoint":{"method":"GET","path":"/v1/hello","responseExample":{"message":"hello"}},"openapiHint":true}}`)}>Backend API preset</button>
  <button type="button" onClick={() => setSpecText(`{"apiVersion":"agentic.sdlc/v1","kind":"SdkIntent","metadata":{"title":"Add pagination helper to SDK","labels":["sdk"],"vcs":"github"},"intent":{"packageName":"@acme/sdk","language":"auto","semverBump":"minor"}}`)}>SDK preset</button>
  <button type="button" onClick={() => setSpecText(`{"apiVersion":"agentic.sdlc/v1","kind":"FrontendIntent","metadata":{"title":"Add settings page","labels":["frontend"],"vcs":"github"},"intent":{"framework":"auto","bundleBudgetKb":250}}`)}>Frontend preset</button>
</div>
<textarea value={specText} onChange={e=>setSpecText(e.target.value)} rows={10} style={{ fontFamily: "monospace" }} />
        <button onClick={createIntent}>Create</button>
      </div>
    </main>
  );
}
