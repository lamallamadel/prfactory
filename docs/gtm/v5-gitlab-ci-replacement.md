# V5: Replace GitLab CI first (Zero Friction)

## Goal
Replace GitLab runner compute first (no YAML changes). GitLab stays the orchestrator/UI.

## How it works
- `prf-gitlab-runner` polls GitLab Jobs API (`POST /api/v4/jobs/request`) using your runner token.
- When it receives a job, it streams trace updates, executes the job on PR Factory executor backend, then marks job success/fail.
- Execution runs in Kubernetes as a short-lived job.

## Setup (POC)
1) Create a GitLab runner token (project/group runner token).
2) Configure `.env`:
   - GITLAB_URL
   - GITLAB_RUNNER_TOKEN
   - PRF_TENANT_ID
3) Start stack:
   - docker compose up --build

## Notes
- V5 supports basic script execution (`script` array), env variables, ref checkout.
- V5.1 now includes baseline artifact handling:
  - dependency artifact download (`jobs/:id/artifacts`) before script execution
  - artifact archive upload to GitLab job with retention (`expire_in`)
  - configurable default retention via `PRF_RUNNER_ARTIFACT_EXPIRE_IN`
- For enterprise hardening: add S3/MinIO cache backend, stricter corruption safeguards, and Kubernetes API-native execution path.
