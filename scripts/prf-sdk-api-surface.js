/**
 * PR Factory SDK API Surface (V3.4)
 *
 * For TS/Node repos:
 * - Extracts exported symbols from src/index.ts (simple regex)
 * - Compares to baseline .agent/baselines/api-surface.txt
 * - If removals detected, requires semverBump == 'major' in .agent/config/sdk-release.json
 *
 * This is intentionally lightweight for POCs.
 */
const fs = require("fs");
const path = require("path");

function readJson(p) { try { return JSON.parse(fs.readFileSync(p, "utf-8")); } catch { return null; } }
function ensureDir(p) { fs.mkdirSync(p, { recursive: true }); }

const cfg = readJson(path.join(".agent","config","sdk-release.json")) || {};
const semver = (cfg.semverBump || "patch").toLowerCase();

const entry = "src/index.ts";
if (!fs.existsSync(entry)) {
  console.log("No src/index.ts found. Skipping API surface check.");
  process.exit(0);
}
const src = fs.readFileSync(entry, "utf-8");

// naive export matcher
const exports = new Set();
const re1 = /export\s+(?:const|function|class|type|interface|enum)\s+([A-Za-z0-9_]+)/g;
let m;
while ((m = re1.exec(src)) !== null) exports.add(m[1]);
const re2 = /export\s*\{([^}]+)\}/g;
while ((m = re2.exec(src)) !== null) {
  m[1].split(",").map(s=>s.trim()).filter(Boolean).forEach(part => {
    const name = part.split(" as ")[0].trim();
    if (name) exports.add(name);
  });
}

const current = Array.from(exports).sort();
ensureDir(path.join(".agent","baselines"));
const baselinePath = path.join(".agent","baselines","api-surface.txt");

if (!fs.existsSync(baselinePath)) {
  fs.writeFileSync(baselinePath, current.join("\n") + "\n", "utf-8");
  console.log("Baseline created:", baselinePath);
  process.exit(0);
}

const baseline = fs.readFileSync(baselinePath, "utf-8").split(/\r?\n/).filter(Boolean).sort();
const baseSet = new Set(baseline);
const curSet = new Set(current);

const removed = baseline.filter(x => !curSet.has(x));
const added = current.filter(x => !baseSet.has(x));

console.log("API surface summary:");
console.log("- added:", added.length);
console.log("- removed:", removed.length);

if (removed.length) {
  console.log("Removed symbols:");
  for (const r of removed) console.log("-", r);
  if (semver !== "major") {
    console.error("API removals require semverBump=major");
    process.exit(2);
  }
}

console.log("API surface check OK");
process.exit(0);
