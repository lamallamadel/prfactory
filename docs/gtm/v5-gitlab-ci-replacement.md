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
- Artifacts upload is not yet implemented (V5.1 target).
- For enterprise: replace kubectl-based job launch with Kubernetes API client and add cache/artifacts.
