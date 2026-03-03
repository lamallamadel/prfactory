/**
 * PR Factory SDK API Extractor Guardrail (V3.6)
 *
 * Uses @microsoft/api-extractor to produce:
 * - .agent/api-extractor/api-report.md  (current)
 * - .agent/baselines/api-report.md      (baseline)
 * - .agent/generated/sdk/api-changes.md (summary suitable for PR comment)
 *
 * Behavior:
 * - If baseline missing -> create baseline and pass.
 * - If baseline exists and current report removes lines -> require semverBump=major.
 *
 * This is a pragmatic diff-based breaking change signal. For full semantic breaking checks,
 * integrate api-extractor's message reporting + custom rules in later versions.
 */
const fs = require("fs");
const path = require("path");
const cp = require("child_process");

function readJson(p) { try { return JSON.parse(fs.readFileSync(p, "utf-8")); } catch { return null; } }
function ensureDir(p) { fs.mkdirSync(p, { recursive: true }); }

const cfg = readJson(path.join(".agent","config","sdk-release.json")) || {};
const semver = (cfg.semverBump || "patch").toLowerCase();

const hasPackageJson = fs.existsSync("package.json");
const hasTsConfig = fs.existsSync("tsconfig.json");
if (!hasPackageJson || !hasTsConfig) {
  console.log("No TS/Node project detected (missing package.json or tsconfig.json). Skipping API Extractor.");
  process.exit(0);
}

ensureDir(path.join(".agent","api-extractor"));
ensureDir(path.join(".agent","baselines"));
ensureDir(path.join(".agent","generated","sdk"));

const extractorConfigPath = fs.existsSync("api-extractor.json")
  ? "api-extractor.json"
  : path.join(".agent","api-extractor","api-extractor.json");

// If config file doesn't exist, create a minimal one pointing to dist types (common patterns).
if (!fs.existsSync(extractorConfigPath)) {
  const minimal = {
    "$schema": "https://developer.microsoft.com/json-schemas/api-extractor/v7/api-extractor.schema.json",
    "mainEntryPointFilePath": "<projectFolder>/dist/index.d.ts",
    "apiReport": { "enabled": true, "reportFolder": "<projectFolder>/.agent/api-extractor", "reportFileName": "api-report.md" },
    "docModel": { "enabled": false },
    "dtsRollup": { "enabled": false },
    "messages": { "compilerMessageReporting": { "default": { "logLevel": "warning" } }, "extractorMessageReporting": { "default": { "logLevel": "warning" } } }
  };
  fs.writeFileSync(extractorConfigPath, JSON.stringify(minimal, null, 2), "utf-8");
}

try {
  // Build types first if possible
  // Use existing scripts when present; otherwise try tsc emit.
  const pkg = readJson("package.json") || {};
  if (pkg.scripts && (pkg.scripts.build || pkg.scripts["build:types"])) {
    try { cp.execSync("npm -s run build:types", { stdio: "inherit" }); }
    catch { try { cp.execSync("npm -s run build", { stdio: "inherit" }); } catch {} }
  } else {
    // fallback: attempt declaration emit into dist
    try { cp.execSync("npx -y tsc -p tsconfig.json --declaration --emitDeclarationOnly --outDir dist", { stdio: "inherit" }); } catch {}
  }

  cp.execSync(`npx -y @microsoft/api-extractor run --local --config ${extractorConfigPath}`, { stdio: "inherit" });
} catch (e) {
  console.error("API Extractor failed");
  process.exit(2);
}

const currentPath = path.join(".agent","api-extractor","api-report.md");
if (!fs.existsSync(currentPath)) {
  console.log("No api-report.md produced. Skipping.");
  process.exit(0);
}

const baselinePath = path.join(".agent","baselines","api-report.md");
const current = fs.readFileSync(currentPath, "utf-8").split(/\r?\n/);

if (!fs.existsSync(baselinePath) || fs.readFileSync(baselinePath, "utf-8").startsWith("# placeholder")) {
  fs.writeFileSync(baselinePath, fs.readFileSync(currentPath, "utf-8"), "utf-8");
  console.log("Baseline created:", baselinePath);
  process.exit(0);
}

const baseline = fs.readFileSync(baselinePath, "utf-8").split(/\r?\n/);
const baseSet = new Set(baseline);
const curSet = new Set(current);

const removed = baseline.filter(l => !curSet.has(l) && l.trim() !== "");
const added = current.filter(l => !baseSet.has(l) && l.trim() !== "");

const summary = [
  "# API Changes (V3.6)",
  "",
  `- added lines: ${added.length}`,
  `- removed lines: ${removed.length}`,
  "",
  "## Notes",
  "- This is a diff of API Extractor api-report.md.",
  "- Removals require semverBump=major.",
  "",
  "## Removed (first 50)",
  ...(removed.slice(0,50).map(x => `- ${x}`)),
  "",
  "## Added (first 50)",
  ...(added.slice(0,50).map(x => `- ${x}`)),
  ""
].join("\n");

fs.writeFileSync(path.join(".agent","generated","sdk","api-changes.md"), summary, "utf-8");

console.log("API Extractor summary written to .agent/generated/sdk/api-changes.md");

if (removed.length && semver !== "major") {
  console.error("API removals require semverBump=major");
  process.exit(2);
}

console.log("API Extractor check OK");
process.exit(0);
