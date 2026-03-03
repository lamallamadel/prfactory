/**
 * PR Factory SDK Metadata Check (V3.3)
 *
 * Checks package.json metadata hygiene for TS/Node SDKs:
 * - name present
 * - version present and semver-ish
 * - files or exports configured (warn if missing)
 *
 * Reads optional config from .agent/config/sdk-release.json.
 * Exits non-zero only for missing critical fields (name/version).
 */
const fs = require("fs");
const path = require("path");

function readJson(p) {
  try { return JSON.parse(fs.readFileSync(p, "utf-8")); } catch { return null; }
}

const cfg = readJson(path.join(".agent","config","sdk-release.json")) || {};
const pkgPath = path.join("package.json");
if (!fs.existsSync(pkgPath)) {
  console.log("No package.json found. Skipping SDK metadata check.");
  process.exit(0);
}

const pkg = readJson(pkgPath) || {};
const errs = [];
if (!pkg.name) errs.push("package.json missing name");
if (!pkg.version) errs.push("package.json missing version");

const semverish = typeof pkg.version === "string" && /^\d+\.\d+\.\d+(-.+)?$/.test(pkg.version);
if (pkg.version && !semverish) console.log("WARN: version not semver-ish:", pkg.version);

if (!pkg.files && !pkg.exports) console.log("WARN: package.json has no files/exports field (may publish too much)");

if (errs.length) {
  console.error("SDK metadata check failed:");
  for (const e of errs) console.error("-", e);
  process.exit(2);
}

console.log("SDK metadata check OK:", pkg.name, pkg.version);
process.exit(0);
