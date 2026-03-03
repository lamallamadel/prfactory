"use client";
import useSWR from "swr";
import { cpGet } from "../../lib/authedFetch";

export default function Webhooks() {
  const { data, error, isLoading } = useSWR("/v1/webhooks/events", cpGet);
  return (
    <main style={{ fontFamily: "ui-sans-serif", padding: 24, maxWidth: 980 }}>
      <h2 style={{ fontSize: 22 }}>Webhook Events</h2>
      {error && <pre style={{ color: "crimson" }}>{String(error)}</pre>}
      {isLoading ? <p>Loading…</p> : (
        <ul>{(data?.events ?? []).map((e: any, idx: number) => <li key={idx}><code>{e.provider}</code> — {e.received_at}</li>)}</ul>
      )}
    </main>
  );
}
