# V4.6 Webhook Normalization + Idempotent Dispatch

## webhook_events normalization
Stored columns:
- provider_event: normalized event name (e.g. github: pull_request.opened; gitlab: merge_request_event.open)
- repo: full_name / path_with_namespace
- ref: branch name

## webhook_dispatches
Primary key: (tenant_id, idempotency_key, rule_id)
Prevents duplicate runs when:
- webhook retries, or
- same webhook hits multiple workers, or
- rule edits cause re-processing.

webhook-worker inserts into webhook_dispatches before creating intent/run; conflicts are skipped.
