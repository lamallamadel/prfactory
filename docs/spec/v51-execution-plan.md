# V5.1 Execution Plan — GitLab Runner Replacement

Date: 2026-03-04  
Branch scope: `feat/v5.1-gitlab-runner-prod`

## Goal
Deliver a production-grade GitLab CI compute replacement with zero YAML changes and measurable reliability.

## Working Model
- `W1`: transport and correctness baseline
- `W2`: compatibility depth (artifacts/cache/job richness)
- `W3`: observability, hardening, release evidence

All merges go `feat/* -> main` with smoke + runner tests required.

## W1 (Foundation, must-pass)

### Ticket W1-1: Trace streaming transport
- Scope: chunked append, retry/backoff, idempotent chunk sequence.
- Files (expected): `services/prf-gitlab-runner/src/gitlab.ts`, `services/prf-gitlab-runner/src/executor.ts`.
- Acceptance:
  - Long logs stream without truncation/corruption.
  - Network transient errors recover automatically.
  - Failures produce explicit reason and job linkable error.

### Ticket W1-2: Job execution contract
- Scope: normalize status transitions, timeout enforcement, retry behavior.
- Acceptance:
  - `pending/running/success/failed/canceled` mapping stable.
  - Timeout kills execution and marks GitLab job failed with reason.

### Ticket W1-3: Security and token handling
- Scope: no secret logging, scoped credential usage only.
- Acceptance:
  - Logs redacted for secrets.
  - No broad static tokens introduced.

## W2 (Compatibility)

### Ticket W2-1: Artifacts compatibility
- Scope: collect artifacts by paths/patterns, upload, retention.
- Acceptance:
  - Artifacts visible in GitLab UI.
  - Retention policy applied/configurable.

### Ticket W2-2: Cache compatibility (GitLab style)
- Scope: key/path semantics, S3/MinIO backend, restore/save phases.
- Acceptance:
  - Cache hit/miss logged.
  - Repeated pipeline shows cache reuse.

### Ticket W2-3: Rich job support
- Scope: variables precedence, basic service containers, retry policy.
- Acceptance:
  - Variables observed in runtime.
  - Basic `services:` workloads supported/documented limits.

## W3 (Prod-readiness + Governance)

### Ticket W3-1: Metrics and attribution
- Scope: queue wait, run duration p50/p95, failure rate, per-tenant usage.
- Acceptance:
  - Metrics exposed and documented.
  - `tenantId/repo/jobId` present in structured logs.

### Ticket W3-2: Rollback and kill-switch
- Scope: disable runner profile without SaaS core impact.
- Acceptance:
  - Clear rollback runbook validated once.

### Ticket W3-3: Release evidence pack
- Scope: update docs and attach proof from real GitLab pipeline.
- Acceptance:
  - `docs/spec/v51-dod-gitlab-ci-replacement.md` all boxes checked.
  - Evidence links: job URL, logs, artifact, cache behavior.

## PR Order (Recommended)

1. `feat/runner-trace-transport` -> W1-1  
2. `feat/runner-status-timeout-retry` -> W1-2  
3. `fix/runner-secret-redaction` -> W1-3  
4. `feat/runner-artifacts-retention` -> W2-1  
5. `feat/runner-cache-s3-minio` -> W2-2  
6. `feat/runner-job-variables-services` -> W2-3  
7. `feat/runner-metrics-attribution` -> W3-1  
8. `chore/runner-rollback-runbook` -> W3-2  
9. `chore/v51-evidence-pack` -> W3-3

## Test Gates per PR

- Unit tests for touched runner modules.
- `scripts/smoke/saas-core.sh` pass (core non-regression).
- New runner smoke (GitLab mock or real project) for runner PRs.
- No merge if trace streaming or artifacts regress.

## Definition of Complete

V5.1 is complete when:
- W1, W2, W3 tickets accepted,
- DoD file is fully checked with evidence,
- one real GitLab pipeline runs end-to-end with artifacts, cache, and trace streaming.
