"use client";
import useSWR from "swr";
import { cpGet, cpPost } from "../../lib/authedFetch";
import { useState } from "react";

export default function Keys() {
  const { data, error, isLoading, mutate } = useSWR("/v1/api-keys", cpGet);
  const [name, setName] = useState("new-key");
  async function create() {
    const out = await cpPost("/v1/api-keys", { name });
    alert("New API key: " + out.apiKey);
    await mutate();
  }
  return (
    <main style={{ fontFamily: "ui-sans-serif", padding: 24, maxWidth: 980 }}>
      <h2 style={{ fontSize: 22 }}>API Keys</h2>
      {error && <pre style={{ color: "crimson" }}>{String(error)}</pre>}
      {isLoading ? <p>Loading…</p> : (
        <ul>{(data?.keys ?? []).map((k: any, idx: number) => <li key={idx}>{k.name} — {k.created_at}</li>)}</ul>
      )}
      <hr style={{ margin: "16px 0" }} />
      <div style={{ display: "flex", gap: 8 }}>
        <input value={name} onChange={e=>setName(e.target.value)} />
        <button onClick={create}>Create</button>
        </div>
  <hr style={{ margin: "16px 0" }} />
  <button onClick={async ()=>{ const name = prompt("Revoke key name?"); if(!name) return; await cpPost("/v1/api-keys/revoke", { name }); await mutate(); }}>Revoke by name</button>
</main>

  );
}
