# V2.5 Additions (Cumulative)

## 1) Exact executor accounting (signed events)
- executor-adapter emits `executor.finished` to policy-gate:
  - POST /v1/events/executor-finished
  - body: { runId, durationSeconds, backend, runHash }
  - header: x-prf-signature = HMAC-SHA256(secret, body)
- policy-gate verifies signature and increments executor_minutes exactly (ceil(durationSeconds/60)).

## 2) Persistent storage (Postgres)
- policy-gate stores:
  - zones, runs (tool_calls/iterations/executor_minutes/capability), audit_events
- orchestrator stores:
  - intents, runs (status/pr_url/last_error/capability/attempts)

Set PRF_DB_URL to enable. Otherwise falls back to in-memory dev mode.

## 3) Compose stack
- docker-compose includes Postgres service.
- services read PRF_DB_URL.
