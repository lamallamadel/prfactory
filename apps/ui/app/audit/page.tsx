"use client";
import { useState } from "react";
import { POLICY } from "../lib/api";

export default function Audit() {
  const [runId, setRunId] = useState("");
  const url = POLICY + "/v1/audit/events" + (runId ? `?runId=${encodeURIComponent(runId)}` : "");
  return (
    <main style={{ fontFamily: "ui-sans-serif", padding: 24, maxWidth: 980 }}>
      <h2 style={{ fontSize: 22 }}>Audit</h2>
      <p>Raw JSONL stream:</p>
      <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
        <input placeholder="RUN_..." value={runId} onChange={e=>setRunId(e.target.value)} />
        <a href={url} target="_blank">Open JSONL</a>
      </div>
      <p style={{ color: "#555" }}>Tip: paste runId for filtered witness chain.</p>
    </main>
  );
}
