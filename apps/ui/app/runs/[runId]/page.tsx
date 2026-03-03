"use client";
import useSWR from "swr";
import Link from "next/link";
import { cpGet } from "../../lib/authedFetch";
import { chipStyle } from "../../lib/ui";

export default function RunDetail({ params }: any) {
  const runId = params.runId as string;
  const { data, error, isLoading } = useSWR(`/v1/runs/${runId}`, cpGet, { refreshInterval: 3000 });

  return (
    <main style={{ fontFamily: "ui-sans-serif", padding: 24, maxWidth: 1100 }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <Link href="/runs">← Runs</Link>
          <h2 style={{ fontSize: 22, margin: 0 }}>Run <code>{runId}</code></h2>
          {data?.status ? <span style={chipStyle(data.status)}>{data.status}</span> : null}
          {data?.templateKind ? <span style={{ color: "#888" }}>{data.templateKind}</span> : null}
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          {data?.prUrl ? <a href={data.prUrl} target="_blank">Open PR</a> : null}
          <Link href="/report">POC Report</Link>
        </div>
      </header>

      {error && <pre style={{ color: "crimson" }}>{String(error)}</pre>}
      {isLoading ? <p>Loading…</p> : (
        <div style={{ display: "grid", gap: 12, gridTemplateColumns: "1fr 0.8fr", marginTop: 14 }}>
          <Card title="Timeline">
            <Timeline status={data?.status} attempts={data?.attempts ?? 0} />
          </Card>
          <Card title="Details">
            <Row label="intentId" value={<code>{data?.intentId}</code>} />
            <Row label="createdAt" value={data?.createdAt} />
            <Row label="updatedAt" value={data?.updatedAt} />
            <Row label="attempts" value={data?.attempts ?? 0} />
            <Row label="lastError" value={data?.lastError ?? "—"} />
          </Card>

          <Card title="Evidence">
            <p style={{ marginTop: 0, color: "#666" }}>
              SDK/Frontend checks write summaries into the branch under <code>.agent/generated/</code>.
            </p>
            <ul style={{ color: "#666" }}>
              <li><code>.agent/generated/sdk/api-changes.md</code> (API Extractor)</li>
              <li><code>.agent/generated/frontend/*</code> (bundle check)</li>
            </ul>
          </Card>
          <Card title="Actions">
            <p style={{ marginTop: 0, color: "#666" }}>Auto-refresh every 3s.</p>
            <Link href="/kpis">View KPIs →</Link>
          </Card>
        </div>
      )}
    </main>
  );
}

function Timeline({ status, attempts }: any) {
  const steps = [
    { k: "Plan", done: true },
  ];
  return (
    <ol style={{ margin: 0, paddingLeft: 18 }}>
      <li style={{ marginBottom: 8, color: "#ddd" }}>Plan ✓</li>
      <li style={{ marginBottom: 8, color: status !== "queued" ? "#ddd" : "#666" }}>RepoWrite {status !== "queued" ? "✓" : "…"}</li>
      <li style={{ marginBottom: 8, color: status ? "#ddd" : "#666" }}>Execute {(status === "completed" || status === "failed" || status === "running") ? "✓" : "…"}</li>
      <li style={{ marginBottom: 8, color: (status === "completed" || status === "failed") ? "#ddd" : "#666" }}>OpenPR {(status === "completed" || status === "failed") ? "✓" : "…"}</li>
      <li style={{ marginBottom: 8, color: (status === "completed" || status === "failed") ? "#ddd" : "#666" }}>Evidence {(status === "completed" || status === "failed") ? "✓" : "…"}</li>
      <li style={{ color: "#888" }}>Attempts: {attempts}</li>
    </ol>
  );
}

function Card({ title, children }: any) {
  return (
    <section style={{ border: "1px solid #222", borderRadius: 14, padding: 14, background: "rgba(255,255,255,0.02)" }}>
      <h3 style={{ marginTop: 0, marginBottom: 10 }}>{title}</h3>
      {children}
    </section>
  );
}
function Row({ label, value }: any) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
      <span style={{ color: "#777" }}>{label}</span>
      <span style={{ textAlign: "right" }}>{value}</span>
    </div>
  );
}
