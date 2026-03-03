"use client";
import { useState } from "react";
import { cpPost } from "../../lib/authedFetch";

export default function Billing() {
  const [planId, setPlanId] = useState("team");
  async function checkout() {
    const out = await cpPost("/v1/billing/checkout", { planId });
    if (out.url) window.open(out.url, "_blank");
    else alert(JSON.stringify(out));
  }
  async function portal() {
    const out = await cpPost("/v1/billing/portal", {});
    if (out.url) window.open(out.url, "_blank");
    else alert(JSON.stringify(out));
  }
  return (
    <main style={{ fontFamily: "ui-sans-serif", padding: 24, maxWidth: 980 }}>
      <h2 style={{ fontSize: 22 }}>Billing</h2>
      <p>Requires Stripe configuration on server.</p>
      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <select value={planId} onChange={e=>setPlanId(e.target.value)}>
          <option value="trial">trial</option>
          <option value="team">team</option>
          <option value="enterprise">enterprise</option>
        </select>
        <button onClick={checkout}>Checkout</button>
        <button onClick={portal}>Billing Portal</button>
      </div>
    </main>
  );
}
