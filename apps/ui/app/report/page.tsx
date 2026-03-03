"use client";
import useSWR from "swr";
import { authedGet, CP } from "../lib/api";
import { getApiKey } from "../lib/auth";
import { useState } from "react";

export default function Report() {
  const [repo, setRepo] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const qs = new URLSearchParams();
  if (repo) qs.set("repo", repo);
  if (from) qs.set("from", from);
  if (to) qs.set("to", to);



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

  const jsonUrl = CP + "/v1/reports/poc" + (qs.toString() ? `?${qs.toString()}` : "");
  const mdUrl = CP + "/v1/reports/poc.md" + (qs.toString() ? `?${qs.toString()}` : "");
  const csvUrl = CP + "/v1/reports/poc.csv" + (qs.toString() ? `?${qs.toString()}` : "");

  const { data, error, isLoading } = useSWR(jsonUrl, authedGet);

  return (
    <main style={{ fontFamily: "ui-sans-serif", padding: 24, maxWidth: 980 }}>
      <h2 style={{ fontSize: 22 }}>POC Report Export</h2>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "12px 0" }}>
        <input placeholder="repo (optional)" value={repo} onChange={e=>setRepo(e.target.value)} />
        <input placeholder="from (ISO date-time)" value={from} onChange={e=>setFrom(e.target.value)} />
        <input placeholder="to (ISO date-time)" value={to} onChange={e=>setTo(e.target.value)} />
        <a href={mdUrl} target="_blank">Download Markdown</a>
        <a href={csvUrl} target="_blank">Download CSV</a>
        <a href={jsonUrl} target="_blank">Open JSON</a>
      </div>
      {error && <pre style={{ color: "crimson" }}>{String(error)}</pre>}
      {isLoading ? <p>Loading…</p> : (
        <section style={{ border: "1px solid #ddd", borderRadius: 12, padding: 12 }}>
          <h3 style={{ marginTop: 0 }}>Preview</h3>
          <pre style={{ whiteSpace: "pre-wrap" }}>{data?.markdown ?? ""}</pre>
        </section>
      )}
    </main>
  );
}
