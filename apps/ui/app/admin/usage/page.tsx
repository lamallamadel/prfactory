"use client";
import useSWR from "swr";
import { cpGet } from "../../lib/authedFetch";

export default function Usage() {
  const { data, error, isLoading } = useSWR("/v1/usage/summary", cpGet);
  return (
    <main style={{ fontFamily: "ui-sans-serif", padding: 24, maxWidth: 980 }}>
      <h2 style={{ fontSize: 22 }}>Usage</h2>
      {error && <pre style={{ color: "crimson" }}>{String(error)}</pre>}
      {isLoading ? <p>Loading…</p> : (
        <ul>{(data?.usage ?? []).map((u: any) => <li key={u.event_type}><code>{u.event_type}</code>: {u.total}</li>)}</ul>
      )}
      <hr style={{ margin: "16px 0" }} />
  <p>Admin actions:</p>
  <button onClick={async ()=>{ const day = prompt("Day (YYYY-MM-DD)"); if(!day) return; const out = await (await import("../../lib/authedFetch")).cpPost("/v1/admin/usage/report-stripe", { day }); alert(JSON.stringify(out)); }}>Report to Stripe (executor minutes)</button>
</main>

  );
}
