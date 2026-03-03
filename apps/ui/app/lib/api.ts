export const ORCH = process.env.NEXT_PUBLIC_ORCH ?? "http://localhost:8080";
export const POLICY = process.env.NEXT_PUBLIC_POLICY ?? "http://localhost:8081";

export async function jget(url: string) {
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

export async function jpost(url: string, body: any) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const txt = await r.text();
  if (!r.ok) throw new Error(txt);
  return JSON.parse(txt);
}

export const CP = process.env.NEXT_PUBLIC_CP ?? "http://localhost:8090";
