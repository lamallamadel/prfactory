"use client";
import useSWR from "swr";
import Link from "next/link";
import { cpGet, cpPost } from "../lib/authedFetch";
import { useMemo, useState } from "react";
import { chipStyle } from "../lib/ui";

export default function Runs() {
  const { data, mutate } = useSWR("/v1/runs", cpGet, { refreshInterval: 4000 });
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");

  const runs = useMemo(() => {
    const xs = (data?.runs ?? []) as any[];
    return xs.filter(r => {
      const okQ = !q || String(r.id).includes(q) || String(r.intentId).includes(q) || String(r.templateKind ?? "").includes(q);
      const okS = !status || String(r.status) === status;
      return okQ && okS;
    });
  }, [data, q, status]);

  const [intentId, setIntentId] = useState("INT_");
  async function startRun() {
    const out = await cpPost("/v1/runs", { intentId });
    await mutate();
    window.location.href = "/runs/" + out.id;
  }

  return (
    <main style={{ fontFamily: "ui-sans-serif", padding: 24, maxWidth: 1100 }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h2 style={{ fontSize: 22 }}>Runs</h2>
        <div style={{ display: "flex", gap: 10 }}>
          <Link href="/wizard">New Run</Link>
        </div>
      </header>

      <section style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "12px 0" }}>
        <input placeholder="search runId / intentId / template" value={q} onChange={e=>setQ(e.target.value)} />
        <select value={status} onChange={e=>setStatus(e.target.value)}>
          <option value="">all statuses</option>
          <option value="queued">queued</option>
          <option value="running">running</option>
          <option value="completed">completed</option>
          <option value="failed">failed</option>
        </select>
      </section>

      {!runs.length ? (
        <section style={{ border: "1px dashed #444", borderRadius: 14, padding: 16 }}>
          <p style={{ marginTop: 0 }}>No runs yet.</p>
          <Link href="/wizard">Create your first run →</Link>
        </section>
      ) : (
        <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: 10 }}>
          {runs.map((r: any) => (
            <li key={r.id} style={{ border: "1px solid #222", borderRadius: 14, padding: 12, background: "rgba(255,255,255,0.02)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center" }}>
                <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                  <Link href={`/runs/${r.id}`}><code>{r.id}</code></Link>
                  <span style={chipStyle(r.status)}>{r.status}</span>
                  {r.templateKind ? <span style={{ color: "#888" }}>{r.templateKind}</span> : null}
                </div>
                <div style={{ display: "flex", gap: 10 }}>
                  {r.prUrl ? <a href={r.prUrl} target="_blank">PR</a> : null}
                </div>
              </div>
              <div style={{ marginTop: 6, color: "#777", fontSize: 13 }}>
                intent: <code>{r.intentId}</code> • attempts: {r.attempts ?? 0}
              </div>
            </li>
          ))}
        </ul>
      )}

      <hr style={{ margin: "18px 0" }} />
      <h3>Start run (by intentId)</h3>
      <div style={{ display: "flex", gap: 8 }}>
        <input value={intentId} onChange={e=>setIntentId(e.target.value)} />
        <button onClick={startRun}>Start</button>
      </div>
    </main>
  );
}
