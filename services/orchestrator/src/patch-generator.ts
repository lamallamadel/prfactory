/**
 * V2.1 Patch generator stub
 *
 * Replace with:
 * - LLM-based codegen (plug-in) OR
 * - template-based scaffolding OR
 * - "agentic" planner that generates diffs
 *
 * For now: creates/updates a file under `.agent/generated/<intentId>.md`
 * so you can validate end-to-end RepoWrite + Preflight + PR creation quickly.
 */
export function generatePatch(intentId: string, title: string) {
  const filePath = `.agent/generated/${intentId}.md`;
  const content = `# Generated Artifact\n\nIntent: ${intentId}\nTitle: ${title}\n\nThis is a V2.1 placeholder patch. Replace patch-generator with real codegen.\n`;
  const patch =
`diff --git a/${filePath} b/${filePath}
new file mode 100644
index 0000000..1111111
--- /dev/null
+++ b/${filePath}
@@ -0,0 +1,7 @@
+${content.split("\n").map(l=>l===""?"+":`+${l}`).join("\n")}
`;
  return { patch, filePath };
}
