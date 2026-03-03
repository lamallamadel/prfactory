# Witness Chain Event Format (JSONL)

Each line is a single JSON object.

## Common fields
- `ts` (ISO8601)
- `runId`
- `type` one of:
  - `run.created`
  - `plan.created`
  - `tool.invoked`
  - `tool.denied`
  - `executor.started`
  - `executor.finished`
  - `pr.opened`
  - `run.completed`
  - `run.failed`
- `hashPrev` (optional) previous event hash
- `hash` sha256 of canonicalized event payload

## Example
```json
{"ts":"2026-03-03T10:00:00Z","runId":"RUN_123","type":"tool.invoked","tool":"RepoRead","input":{"repo":"org/repo","ref":"main","op":"search","pattern":"health"},"hashPrev":"...","hash":"..."}
```
