# V3.6 API Extractor Guardrail

## Target: sdk_api_extractor
- Runs @microsoft/api-extractor to produce `.agent/api-extractor/api-report.md`
- Stores baseline at `.agent/baselines/api-report.md`
- Writes a summary to `.agent/generated/sdk/api-changes.md`

## Breaking rule
- If any lines are removed from the baseline report:
  - Requires `semverBump=major` in `.agent/config/sdk-release.json`

## Why
This is more precise than regex exports and more actionable than raw .d.ts diffs for enterprise SDK governance.
