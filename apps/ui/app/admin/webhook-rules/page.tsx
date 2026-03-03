"use client";
import useSWR from "swr";
import { cpGet, cpPost } from "../../lib/authedFetch";
import { useState } from "react";

export default function WebhookRules() {
  const { data, error, isLoading, mutate } = useSWR("/v1/admin/webhook-rules", cpGet);
  const [provider, setProvider] = useState<"github"|"gitlab">("github");
  const [eventType, setEventType] = useState("pull_request.opened");
  const [repoPattern, setRepoPattern] = useState("*");
  const [intentKind, setIntentKind] = useState("BackendApiIntent");
  const [zoneId, setZoneId] = useState("ZONE_default");

  async function create() {
    const intentSpec = {
      apiVersion: "agentic.sdlc/v1",
      kind: intentKind,
      metadata: { title: "Webhook triggered intent", labels: ["webhook"] },
      intent: { zoneId }
    };
    const out = await cpPost("/v1/admin/webhook-rules", { provider, eventType, repoPattern, intentKind, intentSpec, enabled: true });
    alert("Created rule id " + out.id);
    await mutate();
  }

  return (
    <main style={{ fontFamily: "ui-sans-serif", padding: 24, maxWidth: 980 }}>
      <h2 style={{ fontSize: 22 }}>Webhook Rules</h2>
      {error && <pre style={{ color: "crimson" }}>{String(error)}</pre>}
      {isLoading ? <p>Loading…</p> : (
        <ul>
          {(data?.rules ?? []).map((r: any) => (
            <li key={r.id}>
              <code>{r.provider}</code> {r.event_type} repo:{r.repo_pattern} → {r.intent_kind} [{r.enabled ? "on":"off"}]
              <button style={{ marginLeft: 8 }} onClick={async()=>{ await cpPost("/v1/admin/webhook-rules/toggle", { id: r.id, enabled: !r.enabled }); await mutate(); }}>
                Toggle
              </button>
            </li>
          ))}
        </ul>
      )}
      <hr style={{ margin: "16px 0" }} />
      <h3>Create rule</h3>
      <div style={{ display: "grid", gap: 8 }}>
        <label>Provider
          <select value={provider} onChange={e=>setProvider(e.target.value as any)}>
            <option value="github">github</option>
            <option value="gitlab">gitlab</option>
          </select>
        </label>
        <label>Event type <input value={eventType} onChange={e=>setEventType(e.target.value)} /></label>
        <label>Repo pattern <input value={repoPattern} onChange={e=>setRepoPattern(e.target.value)} /></label>
        <label>Intent kind
          <select value={intentKind} onChange={e=>setIntentKind(e.target.value)}>
            <option value="BackendApiIntent">BackendApiIntent</option>
            <option value="SdkIntent">SdkIntent</option>
            <option value="FrontendIntent">FrontendIntent</option>
          </select>
        </label>
        <label>ZoneId <input value={zoneId} onChange={e=>setZoneId(e.target.value)} /></label>
        <button onClick={create}>Create</button>
      </div>
    </main>
  );
}
