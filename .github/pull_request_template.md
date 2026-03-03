# Summary
- What does this PR change?
- Why now (problem/impact)?

# Scope
- [ ] Control-plane
- [ ] Orchestrator
- [ ] Policy-gate
- [ ] Executor-adapter
- [ ] VCS-adapter
- [ ] Worker / Queues
- [ ] UI
- [ ] Docs

# Risk & Rollback
- Risk level: [low/med/high]
- Rollback plan:
  - [ ] Revert PR
  - [ ] Feature flag / profile off
  - [ ] DB migration rollback / forward-only noted

# Tests
- [ ] `scripts/smoke/saas-core.sh` PASS (attach output)
- [ ] Unit tests (if applicable) PASS
- [ ] Manual smoke steps documented (if needed)

# Security & Compliance
- [ ] No secrets committed (.env ignored)
- [ ] Tenant isolation preserved (`x-tenant-id` enforced where required)
- [ ] Policy-gate rules respected (allowlists, budgets)
- [ ] Audit events still emitted (witness chain)

# Performance / Concurrency
- [ ] Queue behavior verified (plan/execute/vcs)
- [ ] Per-tenant concurrency limit preserved
- [ ] No new unbounded loops / backoff added

# Data / Migrations
- DB changes:
  - [ ] none
  - [ ] additive only
  - [ ] breaking (requires migration plan)
- Migration notes:

# Docs
- [ ] Updated relevant docs/spec
- [ ] Updated `docs/changes/*` (release notes / diff pack)

# Screenshots (UI only)
Attach screenshots/gifs if UI changed.

# Evidence
Links/logs that prove it works (build logs, curl outputs, screenshots).
