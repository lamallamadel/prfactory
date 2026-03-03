import { getApiKey, getSessionToken } from "./auth";
import { CP } from "./api";

function authHeaders() {
  const token = getSessionToken();
  if (token) return { "Authorization": `Bearer ${token}` };
  const k = getApiKey();
  if (k) return { "x-api-key": k };
  return {};
}

export async function cpGet(path: string) {
  const r = await fetch(CP + path, { cache: "no-store", headers: authHeaders() });
  const t = await r.text();
  if (!r.ok) throw new Error(t);
  return JSON.parse(t);
}

export async function cpPost(path: string, body: any) {
  const r = await fetch(CP + path, { method: "POST", headers: { "Content-Type": "application/json", ...authHeaders() }, body: JSON.stringify(body) });
  const t = await r.text();
  if (!r.ok) throw new Error(t);
  return JSON.parse(t);
}
