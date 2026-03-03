# POC Pack — VP Engineering (SaaS B2B Enterprise)
Date: 2026-03-03

## Scope (2 weeks)
**Wedge:** Backend Service (API)

- 2 repos (1 backend API + 1 optional SDK or frontend)
- 10 intents → 10 PRs generated
- Policies: 1 zone (allowlists + budgets)
- Evidence: PR comment + audit export (JSONL)

## KPIs (before/after)
- Time-to-first-passing-PR (median, P90)
- PR iteration count (reviews + CI cycles)
- CI minutes per merged PR (estimate)
- Policy denials (security signal)

## Success criteria
- ≥ 15% improvement in pass-first-time PRs OR ≥ 20% fewer PR iterations
- Audit export validated by AppSec/Compliance
- No production access required; human merge remains in place

## Demo script (5 minutes)
1) Create Zone (policy)
2) Create BackendApiIntent
3) Start run
4) Show PR opened + evidence comment
5) Export audit JSONL
