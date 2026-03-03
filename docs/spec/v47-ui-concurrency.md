# V4.7 UI Polish + Concurrency Optimization

## UI
- /wizard: guided intent builder (Backend / SDK / Frontend)
- /runs: filters + status chips + auto-refresh
- /runs/[runId]: timeline + evidence pointers

## Concurrency
Queues:
- prf:runs:plan
- prf:runs:execute
- prf:runs:vcs

Per-tenant semaphore:
- Redis key sem:<tenantId>
- Limit via PRF_TENANT_CONCURRENCY (default 3)
