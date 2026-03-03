export function getApiKey(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem("prf_api_key");
}
export function setApiKey(k: string) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem("prf_api_key", k);
}

export function getSessionToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem("prf_session_token");
}
export function setSessionToken(t: string) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem("prf_session_token", t);
}
