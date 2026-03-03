"use client";
import { useState } from "react";
import { cpPost } from "../lib/authedFetch";
import Link from "next/link";

type Template = "backend" | "sdk" | "frontend";

export default function Wizard() {
  const [repo, setRepo] = useState("org/repo");
  const [ref, setRef] = useState("main");
  const [zoneId, setZoneId] = useState("ZONE_default");
  const [template, setTemplate] = useState<Template>("backend");
  const [title, setTitle] = useState("Add GET /v1/hello");
  const [method, setMethod] = useState("GET");
  const [path, setPath] = useState("/v1/hello");
  const [packageName, setPackageName] = useState("@acme/sdk");
  const [semverBump, setSemverBump] = useState("minor");
  const [bundleBudgetKb, setBundleBudgetKb] = useState(250);

  async function createIntent() {
    const spec: any = { apiVersion: "agentic.sdlc/v1", metadata: { title, labels: [] }, intent: {} };
    if (template === "backend") {
      spec.kind = "BackendApiIntent";
      spec.metadata.labels = ["backend-api"];
      spec.intent = { stack: { language: "auto" }, endpoint: { method, path, responseExample: { message: "hello" } }, openapiHint: true };
    } else if (template === "sdk") {
      spec.kind = "SdkIntent";
      spec.metadata.labels = ["sdk"];
      spec.intent = { packageName, language: "auto", semverBump };
    } else {
      spec.kind = "FrontendIntent";
      spec.metadata.labels = ["frontend"];
      spec.intent = { framework: "auto", bundleBudgetKb };
    }
    const intent = await cpPost("/v1/intents", { repo, ref, zoneId, spec });
    return intent.id as string;
  }

  async function createRun() {
    const intentId = await createIntent();
    const run = await cpPost("/v1/runs", { intentId });
    window.location.href = "/runs/" + run.id;
  }

  return (
    <main style={{ fontFamily: "ui-sans-serif", padding: 24, maxWidth: 980 }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h2 style={{ fontSize: 22 }}>Intent Wizard</h2>
        <Link href="/runs">Runs</Link>
      </header>

      <section style={{ border: "1px solid #222", borderRadius: 14, padding: 14, marginTop: 12 }}>
        <h3 style={{ marginTop: 0 }}>Context</h3>
        <div style={{ display: "grid", gap: 8 }}>
          <label>Repo <input value={repo} onChange={e=>setRepo(e.target.value)} /></label>
          <label>Ref <input value={ref} onChange={e=>setRef(e.target.value)} /></label>
          <label>ZoneId <input value={zoneId} onChange={e=>setZoneId(e.target.value)} /></label>
        </div>
      </section>

      <section style={{ border: "1px solid #222", borderRadius: 14, padding: 14, marginTop: 12 }}>
        <h3 style={{ marginTop: 0 }}>Template</h3>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button onClick={() => setTemplate("backend")} style={btn(template==="backend")}>Backend API</button>
          <button onClick={() => setTemplate("sdk")} style={btn(template==="sdk")}>Library/SDK</button>
          <button onClick={() => setTemplate("frontend")} style={btn(template==="frontend")}>Frontend</button>
        </div>

        <div style={{ marginTop: 12 }}>
          <label>Title <input value={title} onChange={e=>setTitle(e.target.value)} /></label>
        </div>

        {template === "backend" && (
          <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
            <label>Method
              <select value={method} onChange={e=>setMethod(e.target.value)}>
                <option>GET</option>
                <option>POST</option>
              </select>
            </label>
            <label>Path <input value={path} onChange={e=>setPath(e.target.value)} /></label>
          </div>
        )}

        {template === "sdk" && (
          <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
            <label>Package name <input value={packageName} onChange={e=>setPackageName(e.target.value)} /></label>
            <label>Semver bump
              <select value={semverBump} onChange={e=>setSemverBump(e.target.value)}>
                <option value="patch">patch</option>
                <option value="minor">minor</option>
                <option value="major">major</option>
              </select>
            </label>
          </div>
        )}

        {template === "frontend" && (
          <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
            <label>Bundle budget (KB)
              <input type="number" value={bundleBudgetKb} onChange={e=>setBundleBudgetKb(Number(e.target.value))} />
            </label>
          </div>
        )}
      </section>

      <section style={{ display: "flex", gap: 10, marginTop: 12 }}>
        <button onClick={createRun}>Create Intent + Start Run</button>
      </section>

      <p style={{ color: "#666", marginTop: 12 }}>
        Tip: Zones must allow targets for your template (SDK/Frontend expansions).
      </p>
    </main>
  );
}

function btn(active: boolean) {
  return { padding: "8px 10px", borderRadius: 10, border: "1px solid #333", background: active ? "rgba(31,111,235,0.15)" : "transparent" } as any;
}
