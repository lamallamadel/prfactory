# Operations Runbook (V1)

## Services
- orchestrator: :8080
- policy-gate: :8081
- executor-adapter: :8082
- ui: :3000

## Health
- GET /healthz on each service

## Audit export
- policy-gate: GET /v1/audit/events?runId=...

## On-call checklist
1) Check policy-gate audit for denials/budget exhaustion
2) Check executor-adapter errors/timeouts
3) Validate VCS adapter tokens/permissions (V1.1)

## V2 Services
- vcs-adapter: :8083
- worker: background (BullMQ)
- redis: :6379

## V2.1 Notes
- VCS adapter now performs git clone/apply/push; ensure tokens have repo write permission.
- For GitLab self-managed, set PRF_GITLAB_BASE_URL.

## V2.5 Notes
- Set PRF_DB_URL to enable Postgres persistence.
- Set PRF_EVENT_SECRET consistently across policy-gate and executor-adapter.
- Executor accounting is driven by signed events; check policy-gate audit for `executor.finished`.
