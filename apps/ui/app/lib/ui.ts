export function chipStyle(status: string) {
  const s = (status ?? "").toLowerCase();
  const base = { padding: "2px 8px", borderRadius: 999, fontSize: 12, border: "1px solid #333" } as any;
  if (s === "completed") return { ...base, borderColor: "#1f6feb", color: "#1f6feb" };
  if (s === "failed") return { ...base, borderColor: "#f85149", color: "#f85149" };
  if (s === "running") return { ...base, borderColor: "#d29922", color: "#d29922" };
  if (s === "queued") return { ...base, borderColor: "#8b949e", color: "#8b949e" };
  return base;
}
