# DoD V5.1 — GitLab CI Replacement (prod-grade)

## Objective
Replace GitLab runner compute with PRF (zero YAML changes), while preserving GitLab UX: job statuses, logs, artifacts, cache.

Execution plan reference: `docs/spec/v51-execution-plan.md`

## 1) GitLab Job Coverage
- [ ] `script` array execution
- [x] `variables` applied
- [x] `timeout` parsed and forwarded by runner
- [ ] basic `image` support (docker/k8s runtime)

## 2) Logs / Trace Streaming
- [x] Live trace streaming works (chunked, backoff, retries)
- [ ] No trace corruption under concurrency
- [x] Clear error surfaced on failures (failure reason + actionable hint)

## 3) Artifacts
- [x] Upload artifacts to GitLab job (at least file path patterns)
- [x] Retention policy respected (job `expire_in` + env fallback)
- [ ] Evidence: job page shows artifacts

## 4) Cache
- [x] GitLab cache keys supported
- [x] Backend S3/MinIO supported
- [x] Cache hit/miss visible in logs

## 5) Concurrency & Fairness
- [x] Per-tenant concurrency enforced
- [ ] Global cap configurable
- [ ] No starvation between tenants

## 6) Security
- [ ] No persistent broad tokens (ephemeral / scoped where possible)
- [ ] Secrets never logged
- [ ] Namespace isolation documented (if K8s)
- [ ] Network egress policy documented (basic)

## 7) Observability
- [x] Metrics: queue wait, job duration histogram, failure counters
- [x] Structured logs include tenantId + jobId + repo
- [ ] Basic dashboards or endpoints documented

## 8) Rollback
- [ ] Can disable runner profile without impacting SaaS core
- [ ] Clear rollback steps documented

## 9) Docs
- [x] Updated `docs/gtm/v5-gitlab-ci-replacement.md`
- [x] Updated `.env.example` for artifacts/cache settings

## 10) Validation
- [ ] A real GitLab pipeline ran end-to-end using PRF runner
- [ ] Evidence attached (job URL, logs, artifacts, cache)
- [x] Local runner smoke script passes (`scripts/smoke/runner-v51.sh`)

## Local Smoke (Runner)
- Script: `scripts/smoke/runner-v51.sh`
- Validates:
  - runner profile boots,
  - runner metrics endpoint exposes V5.1 counters/histograms,
  - recent logs checked for Redis/DNS connectivity issues,
  - GitLab URL/token presence in `.env`.

## Real Pipeline Evidence Pack
- POC CI template: `.gitlab/ci/poc-runner-cache-artifacts.yml`
- Evidence file template: `docs/evidence/gitlab-poc-2026-03-04.md`
- Required: two consecutive pipelines to show first-run `cache_miss/cache_store`, second-run `cache_hit`, plus artifact links on GitLab job pages.
