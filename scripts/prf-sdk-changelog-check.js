/**
 * PR Factory SDK CHANGELOG Check (V3.4)
 *
 * Requires:
 * - CHANGELOG.md exists
 * - Contains marker for current intentId (from .agent/config/sdk-release.json)
 *
 * This is deterministic and avoids needing base-branch diff.
 */
const fs = require("fs");
const path = require("path");

function readJson(p) { try { return JSON.parse(fs.readFileSync(p, "utf-8")); } catch { return null; } }

const cfg = readJson(path.join(".agent","config","sdk-release.json")) || {};
const intentId = cfg.intentId || process.env.PRF_INTENT_ID;

if (!fs.existsSync("CHANGELOG.md")) {
  console.error("CHANGELOG.md missing");
  process.exit(2);
}
const txt = fs.readFileSync("CHANGELOG.md", "utf-8");
if (intentId && !txt.includes(intentId)) {
  console.error(`CHANGELOG.md does not contain intent marker: ${intentId}`);
  process.exit(2);
}

console.log("CHANGELOG check OK");
process.exit(0);
