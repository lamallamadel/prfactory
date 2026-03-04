# V5.1 Runner PR5 — Cache S3/MinIO Baseline

Date: 2026-03-04  
Branch: `feat/v5.1-gitlab-runner-prod`

## Delivered

- Added cache parser for GitLab-style cache entries (`key`, `paths`, `policy`).
- Added S3/MinIO cache backend in runner:
  - pull before execution,
  - push after execution,
  - tenant/project-scoped object key format.
- Added explicit cache logs in trace:
  - `cache_hit`,
  - `cache_miss`,
  - `cache_store`,
  - `cache_store_skipped`,
  - `cache_*_error`.
- Added cache env configuration in `.env.example`.
- Wired cache payload through runner -> executor-adapter -> k8s inline executor.
- Added cache archive capture from job workspace paths in executor.

## Current Behavior Notes

- Cache restore no longer uses env-variable payloads.
- Runner sends cache archive in request body, then executor streams it into the job pod (`kubectl exec -i`) before script restore.
- Request body ceiling is configurable via `PRF_HTTP_BODY_LIMIT` (executor-adapter).

## Files

- `/services/prf-gitlab-runner/src/cache.ts`
- `/services/prf-gitlab-runner/src/index.ts`
- `/services/prf-gitlab-runner/src/executor.ts`
- `/services/prf-gitlab-runner/src/gitlab.ts`
- `/services/executor-adapter/src/index.ts`
- `/services/executor-adapter/src/gitlab_job.ts`
- `/services/executor-adapter/src/internal/k8s_inline.ts`
- `/.env.example`
