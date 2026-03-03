# Architecture V1 — Idea → Mergeable PR

## Components
### 1) Orchestrator (Brain)
- Parses Intent Spec
- Resolves stack profile (node/python/go/java)
- Produces a typed Plan (list of steps)
- Generates patch proposals (unified diff)
- Runs bounded repair loop based on deterministic execution results

**Key constraint:** Orchestrator never executes arbitrary shell. It can only call tools through Policy Gate.

### 2) Policy Gate + Agentic IAM (Control Plane)
- Issues ephemeral session identity
- Mints short-lived capability tokens (repo scope + branch prefix + allowed tools + TTL)
- Validates tool call schema + allowlist
- Enforces budgets (tool calls, executor minutes, iterations)
- Writes append-only audit log (“witness chain”)

### 3) Deterministic Executor (Hands)
- Container-native run graph with:
  - pinned toolchains/images
  - content-addressed caching
  - replayable runs
  - artifact hashes
- Provides a stable API: `runGraph(repo, ref, profile, targets, env, timeout)`

### 4) Adapters
- VCS: GitHub + GitLab
- Executor: K8s / VM / local
- Observability: metrics, traces, audit export

## Interfaces
- HTTP API (OpenAPI)
- CLI (thin wrapper over API)
- UI (Zone & Intent management, run dashboard, audit viewer)

## Determinism Rules (V1)
- No arbitrary shell exec tool
- All execution must happen via executor graph targets
- All tool calls must be schema-validated and logged
- PR branches must match prefix `agent/*`

## Mergeable PR Gate
A PR is “mergeable” when:
- build ok
- lint/format ok
- unit ok
- docs updated when required
- policy checks ok
- PR summary includes Acceptance Criteria → Evidence mapping
