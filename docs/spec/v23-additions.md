# V2.3 Additions (Cumulative)

## 1) Capability tokens (JWT)
- policy-gate mints a short-lived JWT per run:
  - scoped to allowlisted tools
  - scoped to repo + branchPrefix
  - TTL from zone policy (identity.sessionTTLMinutes)
- worker uses `Authorization: Bearer <jwt>` when calling /v1/tools/invoke

## 2) Witness chain export sink
- POST policy-gate `/v1/audit/export`
  - target: local dir OR S3/MinIO
  - outputs JSONL with hash chain
- Intended for SIEM ingestion (banking-grade auditability)

## 3) Bounded repair loop skeleton
- Worker on preflight failure calls orchestrator `/v1/runs/:runId/next-patch`
- Orchestrator returns a placeholder patch; replace with real fix generator.
- V2.4 will integrate real LLM/IR repair with iteration budgets enforced by policy gate.

## 4) PR template (AC → Evidence)
- Orchestrator PR body includes checklist mapping acceptance criteria to evidence.
