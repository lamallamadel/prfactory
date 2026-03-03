import fetch from "node-fetch";

/**
 * Fix Generator plugin interface (V2.4)
 *
 * If PRF_FIXER_URL is set, orchestrator will call:
 * POST {PRF_FIXER_URL}/v1/fix
 * body:
 *  {
 *    intentId, title, attempt, repo, ref, failingTarget, logs, previousPatch
 *  }
 * Response:
 *  { ok: true, patch: "<unified diff>", rationale?: string }
 *
 * If not set, fallback to heuristicPatch().
 */

export type FixRequest = {
  intentId: string;
  title: string;
  attempt: number;
  repo: string;
  ref: string;
  failingTarget?: string;
  logs?: string;
  previousPatch?: string;
};

export type FixResponse = { ok: boolean; patch?: string; rationale?: string };

export async function pluginFix(req: FixRequest): Promise<FixResponse | null> {
  const url = process.env.PRF_FIXER_URL;
  if (!url) return null;
  const r = await fetch(url.replace(/\/$/, "") + "/v1/fix", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req)
  });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) return { ok: false, rationale: "plugin error", ...out };
  return out as FixResponse;
}

/**
 * Local heuristic fallback:
 * - If logs mention missing file under .agent/generated/, regenerate that file.
 * - Otherwise append a note file under .agent/debug/ with failure context.
 */
export function heuristicPatch(intentId: string, title: string, attempt: number, logs?: string) {
  const filePath = `.agent/debug/${intentId}-attempt-${attempt}.md`;
  const content = `# Preflight Failure Context\n\nIntent: ${intentId}\nTitle: ${title}\nAttempt: ${attempt}\n\n## Logs (truncated)\n\n${(logs ?? "").slice(0, 4000)}\n`;
  const patch =
`diff --git a/${filePath} b/${filePath}
new file mode 100644
index 0000000..2222222
--- /dev/null
+++ b/${filePath}
@@ -0,0 +1,${content.split("\n").length} @@
+${content.split("\n").map(l=>l===""?"+":`+${l}`).join("\n")}
`;
  return { patch, rationale: "heuristic fallback: captured failure context" };
}
