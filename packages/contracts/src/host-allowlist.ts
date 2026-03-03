export function parseAllowlist(raw?: string): string[] {
  if (!raw) return [];
  return raw.split(",").map(s => s.trim()).filter(Boolean);
}

export function isHostAllowed(host: string, allow: string[]): boolean {
  if (!allow.length) return true; // dev default
  return allow.includes(host);
}
