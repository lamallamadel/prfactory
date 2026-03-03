# V3.4 SDK Guardrails

## Targets
- `sdk_changelog_check`: verifies CHANGELOG.md exists and contains intentId marker.
- `sdk_api_surface`: extracts exported symbols from `src/index.ts`, compares to baseline, and requires `semverBump=major` for removals.

## How it works
- Template writes `.agent/config/sdk-release.json` with intentId + semver bump.
- Checks run deterministically in executor.

## Notes
This is a pragmatic, POC-friendly guardrail. For enterprise hardening, replace the export regex with:
- TypeScript API Extractor, or
- generated .d.ts diff, or
- public symbol graph.
