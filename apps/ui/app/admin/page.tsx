"use client";
import Link from "next/link";

export default function Admin() {
  return (
    <main style={{ fontFamily: "ui-sans-serif", padding: 24, maxWidth: 980 }}>
      <h2 style={{ fontSize: 22 }}>Admin Console</h2>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        <Link href="/admin/usage">Usage</Link>
        <Link href="/admin/limits">Limits</Link>
        <Link href="/admin/keys">API Keys</Link>
        <Link href="/admin/webhooks">Webhook Events</Link>
        <Link href="/admin/webhook-rules">Webhook Rules</Link>
        <Link href="/admin/billing">Billing</Link>
      </div>
    </main>
  );
}
