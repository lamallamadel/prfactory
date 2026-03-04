# DoD V5.1 — GitLab CI Replacement (prod-grade)

## Objective
Replace GitLab runner compute with PRF (zero YAML changes), while preserving GitLab UX: job statuses, logs, artifacts, cache.

Execution plan reference: `docs/spec/v51-execution-plan.md`

## 1) GitLab Job Coverage
- [ ] `script` array execution
- [ ] `variables` applied
- [ ] `timeout` enforced
- [ ] basic `image` support (docker/k8s runtime)

## 2) Logs / Trace Streaming
- [ ] Live trace streaming works (chunked, backoff, retries)
- [ ] No trace corruption under concurrency
- [ ] Clear error surfaced on failures

## 3) Artifacts
- [ ] Upload artifacts to GitLab job (at least file path patterns)
- [ ] Retention policy respected
- [ ] Evidence: job page shows artifacts

## 4) Cache
- [ ] GitLab cache keys supported
- [ ] Backend S3/MinIO supported
- [ ] Cache hit/miss visible in logs

## 5) Concurrency & Fairness
- [ ] Per-tenant concurrency enforced
- [ ] Global cap configurable
- [ ] No starvation between tenants

## 6) Security
- [ ] No persistent broad tokens (ephemeral / scoped where possible)
- [ ] Secrets never logged
- [ ] Namespace isolation documented (if K8s)
- [ ] Network egress policy documented (basic)

## 7) Observability
- [ ] Metrics: queue wait, job duration p50/p95, failure rate
- [ ] Structured logs include tenantId + jobId + repo
- [ ] Basic dashboards or endpoints documented

## 8) Rollback
- [ ] Can disable runner profile without impacting SaaS core
- [ ] Clear rollback steps documented

## 9) Docs
- [ ] Updated `docs/gtm/v5-gitlab-ci-replacement.md`
- [ ] Updated `.env.example` for artifacts/cache settings

## 10) Validation
- [ ] A real GitLab pipeline ran end-to-end using PRF runner
- [ ] Evidence attached (job URL, logs, artifacts, cache)
