/**
 * PR Factory SDK .d.ts Diff (V3.5)
 *
 * Goal: provide a more precise public API guardrail for TS/Node SDKs than regex exports.
 *
 * How:
 * - Runs `tsc --declaration --emitDeclarationOnly` into `.agent/tmp-dts`
 * - Concatenates generated `.d.ts` files into `.agent/tmp-dts/public.d.ts`
 * - If no baseline exists at `.agent/baselines/public.d.ts`, creates it and exits 0
 * - Otherwise diffs baseline vs current:
 *    - If removals detected and semverBump != major -> fail
 *
 * Notes:
 * - This is still lightweight and doesn't require API Extractor.
 * - For large monorepos, you may want to point tsc to a project tsconfig via PRF_TSC_PROJECT.
 */
const fs = require("fs");
const path = require("path");
const cp = require("child_process");

function readJson(p) { try { return JSON.parse(fs.readFileSync(p, "utf-8")); } catch { return null; } }
function ensureDir(p) { fs.mkdirSync(p, { recursive: true }); }
function walk(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const name of fs.readdirSync(dir)) {
    const fp = path.join(dir, name);
    const st = fs.statSync(fp);
    if (st.isDirectory()) out.push(...walk(fp));
    else out.push(fp);
  }
  return out;
}

const cfg = readJson(path.join(".agent","config","sdk-release.json")) || {};
const semver = (cfg.semverBump || "patch").toLowerCase();
const project = process.env.PRF_TSC_PROJECT || "tsconfig.json";
if (!fs.existsSync(project)) {
  console.log("No tsconfig.json found. Skipping d.ts diff.");
  process.exit(0);
}

const outDir = path.join(".agent","tmp-dts");
ensureDir(outDir);

try {
  cp.execSync(`npx -y tsc -p ${project} --declaration --emitDeclarationOnly --outDir ${outDir}`, { stdio: "inherit" });
} catch (e) {
  console.error("tsc declaration emit failed");
  process.exit(2);
}

const dtsFiles = walk(outDir).filter(f => f.endsWith(".d.ts")).sort();
if (!dtsFiles.length) {
  console.log("No .d.ts files produced. Skipping.");
  process.exit(0);
}

const concatPath = path.join(outDir, "public.d.ts");
const combined = dtsFiles.map(f => `// FILE: ${f}\n` + fs.readFileSync(f, "utf-8")).join("\n\n");
fs.writeFileSync(concatPath, combined, "utf-8");

ensureDir(path.join(".agent","baselines"));
const baselinePath = path.join(".agent","baselines","public.d.ts");

if (!fs.existsSync(baselinePath) || fs.readFileSync(baselinePath, "utf-8").startsWith("# placeholder")) {
  fs.writeFileSync(baselinePath, combined, "utf-8");
  console.log("Baseline created:", baselinePath);
  process.exit(0);
}

const baseline = fs.readFileSync(baselinePath, "utf-8").split(/\r?\n/);
const current = combined.split(/\r?\n/);

// Very lightweight "removal" detection:
const baseExports = new Set(baseline.filter(l => l.startsWith("export ")));
const curExports = new Set(current.filter(l => l.startsWith("export ")));
const removed = Array.from(baseExports).filter(l => !curExports.has(l));

console.log("d.ts diff summary:");
console.log("- baseline export lines:", baseExports.size);
console.log("- current export lines:", curExports.size);
console.log("- removed export lines:", removed.length);

if (removed.length) {
  console.log("Removed export lines (first 20):");
  removed.slice(0,20).forEach(r => console.log("-", r));
  if (semver !== "major") {
    console.error("Removed public API requires semverBump=major");
    process.exit(2);
  }
}

console.log("d.ts diff OK");
process.exit(0);
