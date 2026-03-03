# V3.2 Expansion Checks

## SDK dry-run (target: sdk_dryrun)
- Node: `npm pack` (or `pnpm pack` if available)
- Python: `python -m build` (wheel/sdist)
- Java: `mvn -DskipTests package` or `gradle assemble`

No publishing is performed.

## Frontend bundle check (target: bundle_check)
- Runs `node scripts/prf-bundle-check.js` (fail-fast)
- Detects output:
  - Next: `.next/static/chunks`
  - Vite: `dist/assets`
- Budget read from `.agent/config/frontend-bundle-budget.json` or `PRF_BUNDLE_BUDGET_KB`.


## SDK changelog and API surface (V3.4)
- sdk_changelog_check: CHANGELOG must include intentId marker
- sdk_api_surface: detects removed exports and requires semverBump=major
