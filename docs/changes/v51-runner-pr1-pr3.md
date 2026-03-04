# V5.1 Runner Incremental Delivery (PR1-PR3)

Date: 2026-03-04  
Branch: `feat/v5.1-gitlab-runner-prod`

## Scope Delivered

### PR1 — Runner Core Hardening
- Parse GitLab job metadata: `timeout`, `retry`, `services`, `artifacts`, `dependencies`.
- Better failure mapping to GitLab:
  - `script_failure`
  - `runner_system_failure`
  - `stuck_or_timeout_failure`
- Actionable trace messages on failure.
- Per-job tenant override (`PRF_TENANT_ID` variable) with tenant-aware semaphore key.

Files:
- `/services/prf-gitlab-runner/src/index.ts`
- `/services/prf-gitlab-runner/src/gitlab.ts`
- `/services/prf-gitlab-runner/src/executor.ts`

### PR2 — Observability Baseline
- Prometheus endpoint (`/metrics`) on configurable `METRICS_PORT`.
- Metrics added:
  - `prf_gitlab_runner_jobs_total{result=...}`
  - `prf_gitlab_runner_poll_errors_total`
  - `prf_gitlab_runner_queue_wait_seconds`
  - `prf_gitlab_runner_job_duration_seconds`
- Structured logs enriched with `tenantId`, `jobId`, `repo`, `ref`.

Files:
- `/services/prf-gitlab-runner/src/index.ts`
- `/services/prf-gitlab-runner/package.json`

### PR3 — Artifacts Baseline
- Artifact upload to GitLab jobs via JOB-TOKEN.
- Artifact download helper for dependency jobs.
- Retention support (`expire_in`) with default fallback env:
  - `PRF_RUNNER_ARTIFACT_EXPIRE_IN=7 days`
- Docs updated for current V5.1 artifact scope.

Files:
- `/services/prf-gitlab-runner/src/gitlab.ts`
- `/services/prf-gitlab-runner/src/index.ts`
- `/.env.example`
- `/docs/gtm/v5-gitlab-ci-replacement.md`

## Validation

- `pnpm --filter @prf/gitlab-runner build` passes.
- Note: `@prf/executor-adapter` full TypeScript build currently has pre-existing unrelated errors outside this PR scope; runner package compiles.

## Remaining for DoD V5.1

- Cache backend S3/MinIO + cache hit/miss logging.
- Artifact corruption/idempotency safeguards (strong checksum + dedupe key end-to-end).
- Real pipeline evidence attachment (job URLs, artifact links, cache proof).
