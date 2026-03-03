# V2 Additions (Cumulative on V1)

## 1) Async worker/queue
- BullMQ + Redis
- Orchestrator enqueues run jobs to `prf:runs`
- Worker executes: preflight (RunGraph) → open PR/MR (OpenPR)

Environment:
- `PRF_REDIS_URL` (default redis://localhost:6379)

## 2) Real VCS adapter
Service: `services/vcs-adapter` on :8083
- Endpoint: POST `/v1/vcs/open-pr`
- Supports:
  - GitHub PR creation via GitHub REST API
  - GitLab MR creation via GitLab REST API

Auth:
- `PRF_GITHUB_TOKEN`
- `PRF_GITLAB_TOKEN`

## 3) Real executor backends
Service: `services/executor-adapter` on :8082

Backends:
- `PRF_EXEC_BACKEND=stub` (default)
- `PRF_EXEC_BACKEND=dagger` (developer-mode: mounts local directory)
- `PRF_EXEC_BACKEND=k8s` (creates Kubernetes Job; skeleton)

## 4) State model
- Orchestrator run status updated by worker callbacks:
  - POST `/v1/runs/:runId/complete`
  - POST `/v1/runs/:runId/fail`

V2.1 will add:
- Real RepoRead/RepoWrite via git clone + patch apply + push
- Plan generation that includes patch steps
