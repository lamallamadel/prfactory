"use client";
import useSWR from "swr";
import { cpGet } from "../../lib/authedFetch";

export default function Limits() {
  const { data, error, isLoading } = useSWR("/v1/limits", cpGet);
  return (
    <main style={{ fontFamily: "ui-sans-serif", padding: 24, maxWidth: 980 }}>
      <h2 style={{ fontSize: 22 }}>Limits</h2>
      {error && <pre style={{ color: "crimson" }}>{String(error)}</pre>}
      {isLoading ? <p>Loading…</p> : <pre style={{ whiteSpace: "pre-wrap" }}>{JSON.stringify(data, null, 2)}</pre>}
    </main>
  );
}
