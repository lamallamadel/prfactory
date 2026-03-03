# Sprint Plan — V1 (6 sprints, 2 weeks each)

## Sprint 0 — Repo bootstrap + contracts (Week 1-2)
Deliverables:
- Monorepo scaffold
- OpenAPI v1
- Tool schemas + zone policy schema
- Witness chain event format
- Local dev workflow (pnpm dev)

Acceptance:
- `pnpm dev` runs services
- `pnpm test` passes
- OpenAPI validated

## Sprint 1 — Policy Gate MVP (Week 3-4)
Deliverables:
- Capability token mint/verify (in-memory ok)
- Tool allowlist + JSON schema validation
- Budget counters (tool calls, iterations)
- Audit event writer (JSONL)

Acceptance:
- Tool invocation denied when outside policy
- Audit events emitted for each request

## Sprint 2 — VCS Adapters MVP (Week 5-6)
Deliverables:
- GitHub adapter: RepoRead/RepoWrite/OpenPR/CommentPR (stubbed or real)
- GitLab adapter: same (stubbed or real)
- Adapter selection via repo config

Acceptance:
- Can open a PR/MR in a sandbox repo

## Sprint 3 — Deterministic Executor Adapter MVP (Week 7-8)
Deliverables:
- `RunGraph` adapter with profiles:
  - node, python, go, java (minimal commands)
- Local execution backend (docker optional)
- Cache key strategy v1 (content hash)

Acceptance:
- RunGraph returns replayable logs + artifact hashes

## Sprint 4 — Orchestrator MVP (Week 9-10)
Deliverables:
- Intent parser + plan generator
- Patch generation interface (stub LLM; plug-in later)
- Bounded repair loop using RunGraph failures
- PR summary + AC→Evidence mapping generator

Acceptance:
- From an intent spec, produces PR with passing preflight in demo repo

## Sprint 5 — UI + CLI polish (Week 11-12)
Deliverables:
- UI: zone list/create, intent create/run, run detail view, audit viewer
- CLI: init/run/status/audit export
- RBAC hooks (placeholder), auth (simple token) + rate limiting

Acceptance:
- Non-engineer can run end-to-end flow via UI
