# V3.0 KPI Dashboard + POC Report Export

## KPIs (definitions)
- **time_to_first_passing_pr_sec**: `runs.updated_at - runs.created_at` for `status=completed`
- **pass_rate**: completed / (completed + failed)
- **iterations**: `runs.attempts` (bounded repair attempts; proxy for PR iteration)
- **executor_minutes**: policy-gate `runs.executor_minutes` (exact accounting)
- **policy_denials**: count of audit_events where event_type == 'tool.denied'

## Endpoints (Orchestrator)
- GET `/v1/kpis/summary?repo=&from=&to=`
- GET `/v1/reports/poc?repo=&from=&to=` -> JSON summary + markdown + csv
- GET `/v1/reports/poc.md?...` -> markdown
- GET `/v1/reports/poc.csv?...` -> csv
