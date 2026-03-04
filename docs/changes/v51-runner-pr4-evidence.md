# V5.1 Runner PR4 — Smoke & Evidence Wiring

Date: 2026-03-04  
Branch: `feat/v5.1-gitlab-runner-prod`

## Delivered

- Added dedicated runner smoke script:
  - `/scripts/smoke/runner-v51.sh`
- Smoke validates:
  - runner profile boot via compose (`core+runner` profiles),
  - runner `/metrics` availability and key metric families,
  - recent logs for Redis/DNS connectivity errors,
  - presence of required GitLab env vars (`GITLAB_URL`, `GITLAB_RUNNER_TOKEN`).

## Latest Local Run

- Command: `./scripts/smoke/runner-v51.sh`
- Result: `pass`
- Evidence emitted by script:
  - `runner_metrics: ok`
  - `runner_logs_checked: ok`
  - `gitlab_env_present: ok`

## Remaining for full DoD 10/10

- Attach a real GitLab pipeline URL executed via PRF runner.
- Attach artifact link visible on GitLab job page.
- Attach cache proof (hit/miss logs) once cache backend work is merged.
