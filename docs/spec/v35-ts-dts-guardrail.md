# V3.5 TypeScript .d.ts Guardrail

## Target: sdk_dts_diff
- Generates `.d.ts` via `tsc --declaration --emitDeclarationOnly`
- Concatenates into `.agent/tmp-dts/public.d.ts`
- Baseline stored at `.agent/baselines/public.d.ts`

## Breaking change rule
- If any `export ...` lines present in baseline are missing from current:
  - Requires `semverBump=major` in `.agent/config/sdk-release.json`

## Why this exists
Regex export matching is too weak. `.d.ts` diff is a pragmatic middle ground before introducing API Extractor.
