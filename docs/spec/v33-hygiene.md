# V3.3 Release Hygiene

## Frontend bundle_check (fail-fast)
- bundle_check now fails the run when over budget.
- Report includes top 10 largest JS/CSS files.

## SDK hygiene
- SDK template now scaffolds:
  - CHANGELOG.md
  - release checklist
  - sdk-release.json config
- sdk_dryrun now includes metadata checks (Node) and build/package checks.

## Recommendation
For SaaS enterprise POCs:
- Start with Backend API wedge.
- Expand to SDK where release hygiene pain exists.
- Expand to Frontend where bundle regressions are a known issue.
