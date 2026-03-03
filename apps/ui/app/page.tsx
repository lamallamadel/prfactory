import Link from "next/link";

export default function Page() {
  return (
    <main style={{ fontFamily: "ui-sans-serif", padding: 24, maxWidth: 1100 }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <h1 style={{ fontSize: 28, marginBottom: 6 }}>PR Factory Cloud</h1>
          <p style={{ color: "#666", marginTop: 0 }}>Intent → mergeable PR, governed and auditable.</p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link href="/login">Login</Link>
          <Link href="/admin">Admin</Link>
          <Link href="/wizard">New Run</Link>
          <Link href="/runs">Runs</Link>
          <Link href="/kpis">KPIs</Link>
          <Link href="/report">POC Report</Link>
        </div>
      </header>

      <section style={{ marginTop: 18, display: "grid", gap: 12, gridTemplateColumns: "1.2fr 0.8fr" }}>
        <Card title="Quick action">
          <p style={{ marginTop: 0, color: "#555" }}>
            Create an Intent with a guided form (Backend / SDK / Frontend), then start a run.
          </p>
          <Link href="/wizard">Open Intent Wizard →</Link>
        </Card>
        <Card title="Getting started">
          <ol style={{ margin: 0, paddingLeft: 18, color: "#555" }}>
            <li>Login (session or API key)</li>
            <li>Create Zone policy</li>
            <li>Create Intent</li>
            <li>Start run → PR</li>
          </ol>
          <div style={{ marginTop: 10, display: "flex", gap: 10 }}>
            <Link href="/zones">Zones</Link>
            <Link href="/wizard">Wizard</Link>
          </div>
        </Card>
      </section>

      <section style={{ marginTop: 16 }}>
        <Card title="Operations">
          <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
            <Link href="/runs">Runs</Link>
            <Link href="/audit">Audit</Link>
            <Link href="/admin/usage">Usage</Link>
            <Link href="/admin/limits">Limits</Link>
            <Link href="/admin/webhook-rules">Webhook Rules</Link>
          </div>
        </Card>
      </section>
    </main>
  );
}

function Card({ title, children }: any) {
  return (
    <section style={{ border: "1px solid #222", borderRadius: 14, padding: 14, background: "rgba(255,255,255,0.02)" }}>
      <h3 style={{ margin: 0, marginBottom: 10 }}>{title}</h3>
      {children}
    </section>
  );
}
