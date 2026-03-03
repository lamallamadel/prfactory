# Expansion Playbook (V3.1)
Date: 2026-03-03

## Land (Backend API)
- Use `BackendApiIntent` to generate PRs for API changes
- Measure KPIs via V3.0 dashboard + report export

## Expand (SDK)
Signals to expand:
- Multiple client teams consume an internal SDK
- Release hygiene issues (versioning/changelog)
- High regression risk

Pitch:
- "Standardize SDK releases with semver + changelog guardrails and examples scaffold."

## Expand (Frontend)
Signals to expand:
- Regressions due to build/lint/test drift across apps
- Bundle size regressions impacting performance

Pitch:
- "Introduce bundle budgets + standard checks without rewriting CI."
