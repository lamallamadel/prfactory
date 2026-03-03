"use client";
import { useState } from "react";
import { setApiKey, setSessionToken } from "../lib/auth";
import { CP } from "../lib/api";

export default function Login() {
  const [apiKey, setK] = useState("");
  const [tenantId, setTenantId] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPw] = useState("");

  async function doLogin() {
    const r = await fetch(CP + "/v1/session/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tenantId, email, password })
    });
    const t = await r.text();
    if (!r.ok) return alert(t);
    const out = JSON.parse(t);
    setSessionToken(out.token);
    alert("Session saved. Go back home.");
  }

  return (
    <main style={{ fontFamily: "ui-sans-serif", padding: 24, maxWidth: 760 }}>
      <h2 style={{ fontSize: 22 }}>Login</h2>

      <section style={{ border: "1px solid #ddd", borderRadius: 12, padding: 12, marginBottom: 14 }}>
        <h3 style={{ marginTop: 0 }}>User session (recommended)</h3>
        <div style={{ display: "grid", gap: 8 }}>
          <input value={tenantId} onChange={e=>setTenantId(e.target.value)} placeholder="tenantId (TEN_...)" />
          <input value={email} onChange={e=>setEmail(e.target.value)} placeholder="email" />
          <input value={password} onChange={e=>setPw(e.target.value)} placeholder="password" type="password" />
          <button onClick={doLogin}>Login</button>
        </div>
        <p style={{ color: "#555" }}>Admin can create users via API: <code>POST /v1/users</code> (admin only).</p>
      </section>

      <section style={{ border: "1px solid #ddd", borderRadius: 12, padding: 12 }}>
        <h3 style={{ marginTop: 0 }}>API key (automation)</h3>
        <p>Paste your tenant API key (from <code>/v1/admin/bootstrap</code>).</p>
        <div style={{ display: "flex", gap: 8 }}>
          <input style={{ flex: 1 }} value={apiKey} onChange={e=>setK(e.target.value)} placeholder="api_key..." />
          <button onClick={() => { setApiKey(apiKey); alert("Saved. Go back home."); }}>Save</button>
        </div>
      </section>
    </main>
  );
}
