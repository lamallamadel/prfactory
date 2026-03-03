/**
 * PR Factory Frontend Bundle Check (V3.3)
 *
 * Reads budget from:
 * - .agent/config/frontend-bundle-budget.json (preferred)
 * - PRF_BUNDLE_BUDGET_KB env (fallback)
 *
 * Detects build output:
 * - Next.js: .next/static/chunks/**/*.js + .next/static/css/**/*.css
 * - Vite: dist/assets/**/*.{js,css}
 *
 * Exits non-zero if total JS+CSS size exceeds budget.
 */
const fs = require("fs");
const path = require("path");

function readJson(p) {
  try { return JSON.parse(fs.readFileSync(p, "utf-8")); } catch { return null; }
}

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

function humanKb(bytes) { return Math.round(bytes / 1024); }

const cfg = readJson(path.join(".agent","config","frontend-bundle-budget.json")) || {};
const budgetKb = Number(process.env.PRF_BUNDLE_BUDGET_KB || cfg.bundleBudgetKb || 250);

const nextChunks = path.join(".next","static","chunks");
const nextCss = path.join(".next","static","css");
const viteAssets = path.join("dist","assets");

let files = [];
if (fs.existsSync(nextChunks) || fs.existsSync(nextCss)) {
  files = [
    ...walk(nextChunks).filter(f => f.endsWith(".js")),
    ...walk(nextCss).filter(f => f.endsWith(".css")),
  ];
} else if (fs.existsSync(viteAssets)) {
  files = walk(viteAssets).filter(f => f.endsWith(".js") || f.endsWith(".css"));
} else {
  console.log("No known build output found (.next/static/* or dist/assets). Skipping bundle check.");
  process.exit(0);
}

const stats = files.map(f => ({ file: f, size: fs.statSync(f).size })).sort((a,b)=>b.size-a.size);
const totalBytes = stats.reduce((a,b)=>a+b.size, 0);
const totalKb = humanKb(totalBytes);

console.log(`Bundle total: ${totalKb} KB (budget ${budgetKb} KB)`);
console.log("Top files:");
for (const s of stats.slice(0, 10)) {
  console.log(`- ${s.file}: ${humanKb(s.size)} KB`);
}

if (totalKb > budgetKb) {
  console.error("Bundle budget exceeded.");
  process.exit(2);
}
process.exit(0);
