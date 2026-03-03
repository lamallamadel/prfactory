"use client";
import useSWR from "swr";
import { authedGet, CP } from "../lib/api";
import { getApiKey } from "../lib/auth";
import { useState } from "react";

export default function KPIs() {
  const [repo, setRepo] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const qs = new URLSearchParams();
  if (repo) qs.set("repo", repo);
  if (from) qs.set("from", from);
  if (to) qs.set("to", to);
  const url = CP + "/v1/kpis/summary" + (qs.toString() ? `?${qs.toString()}` : "");
  const { data, error, isLoading } = useSWR(url, authedGet);
  const k = data?.kpis;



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

  return (
    <main style={{ fontFamily: "ui-sans-serif", padding: 24, maxWidth: 980 }}>
      <h2 style={{ fontSize: 22 }}>KPI Dashboard</h2>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "12px 0" }}>
        <input placeholder="repo (optional)" value={repo} onChange={e=>setRepo(e.target.value)} />
        <input placeholder="from (ISO date-time)" value={from} onChange={e=>setFrom(e.target.value)} />
        <input placeholder="to (ISO date-time)" value={to} onChange={e=>setTo(e.target.value)} />
        <a href={url} target="_blank">Open JSON</a>
      </div>
      {error && <pre style={{ color: "crimson" }}>{String(error)}</pre>}
      {isLoading ? <p>Loading…</p> : (
        <div style={{ display: "grid", gap: 10 }}>
          <Card title="Runs">
            <Row label="Total" value={k?.runs_total} />
            <Row label="Completed" value={k?.runs_completed} />
            <Row label="Failed" value={k?.runs_failed} />
            <Row label="Pass rate" value={k ? Math.round(k.pass_rate * 100) + "%" : ""} />
          </Card>

          <Card title="Speed">
            <Row label="Time-to-first-passing PR (median)" value={fmtSec(k?.time_to_first_passing_pr_sec_median)} />
            <Row label="Time-to-first-passing PR (P90)" value={fmtSec(k?.time_to_first_passing_pr_sec_p90)} />
            <Row label="Iterations median" value={k?.iterations_median} />
          </Card>

          <Card title="Cost & Governance">
            <Row label="Executor minutes total" value={k?.executor_minutes_total} />
            <Row label="Executor minutes / completed run (avg)" value={k?.executor_minutes_per_completed_run_avg} />
            <Row label="Policy denials" value={k?.policy_denials_total} />
          </Card>
        </div>
      )}
    </main>
  );
}

function fmtSec(v: any) {
  if (v === null || v === undefined || v === "") return "n/a";
  const s = Number(v);
  if (s < 60) return s + "s";
  const m = Math.floor(s/60);
  const r = s % 60;
  return `${m}m ${r}s`;
}

function Card({ title, children }: any) {
  return (
    <section style={{ border: "1px solid #ddd", borderRadius: 12, padding: 12 }}>
      <h3 style={{ margin: 0, marginBottom: 8 }}>{title}</h3>
      {children}
    </section>
  );
}

function Row({ label, value }: any) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
      <span style={{ color: "#555" }}>{label}</span>
      <strong>{value ?? "—"}</strong>
    </div>
  );
}
