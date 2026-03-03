# Agentic PR Factory — V5.0 (Idea → Mergeable PR)
Date: 2026-03-03

This repository is a **starter implementation pack** for V2 architecture:
**Idea / Intent Spec → deterministic preflight → mergeable PR/MR**, using:

- **Orchestrator (Brain):** plans + proposes patches and bounded repair loop
- **Policy Gate + Agentic IAM (Control Plane):** capability tokens, budgets, allowlists, audit (witness chain)
- **Deterministic Executor (Hands):** container-native execution graph (Dagger-like interface)
- **Adapters:** GitHub/GitLab VCS, Executor (K8s/VM/local), Observability
- **Interfaces:** UI + CLI + HTTP API

> V2 is *not* a full CI/CD replacement. It creates mergeable PRs with strong guardrails.

## Quick Start (Local Dev)
1. Requirements: Node 20+, pnpm, Docker (optional), kubectl (optional)
2. Install:
   ```bash
   pnpm i
   ```
3. Run API services (dev):
   ```bash
   pnpm dev
   ```
4. Run CLI:
   ```bash
   pnpm cli --help
   ```
5. UI:
   ```bash
   pnpm ui
   ```

## High-level Workflow
1. Create intent spec file: `/.agent/intent/INT-...yaml`
2. Run:
   ```bash
   prf run --repo org/repo --ref main --intent .agent/intent/INT-...yaml
   ```
3. System:
   - reads repo (RepoRead)
   - generates plan
   - applies patch (RepoWrite) to `agent/<intent-id>`
   - runs deterministic preflight (RunGraph)
   - opens PR/MR (OpenPR)
   - comments evidence (CommentPR)

## Docs
- Specs: `docs/spec/`
- APIs: `docs/api/openapi.yaml`
- Zone policies: `schemas/zones/`
- Tool schemas: `schemas/tools/`
- Sprint plan: `planning/sprints.md`

## Security posture (V2)
- No deployment tools
- No arbitrary shell execution
- TTL capability tokens scoped to repo + branch prefix + actions
- Immutable audit log (JSONL witness chain)


## V2 Additions
- Real GitHub/GitLab adapters (auth + PR/MR creation)
- Async run worker/queue (BullMQ + Redis)
- Real executor backends: Kubernetes Job runner and Dagger (Node SDK)

## V2.1 Additions
- Real RepoRead/RepoWrite via git clone + patch apply + push
- End-to-end worker flow: plan includes patch + preflight + PR/MR
- Kubernetes executor backend waits for Job completion and collects logs

## V2.2 Additions
- Kubernetes executor backend: repo clone + stack profiles (node/python/go/java) + optional cache PVC
- Policy-gate server-side enforcement of denyPaths + patch path scanning (minimatch)
- Real CommentPR (GitHub issue comments / GitLab MR notes)

## V2.3 Additions
- Capability tokens (JWT) minted by policy-gate with TTL + scopes (repo/branch/tools)
- Witness chain export sink (S3/MinIO + local file) with JSONL canonical hashing
- Orchestrator bounded repair loop skeleton (preflight failures trigger patch iterations up to budget)
- PR template: Acceptance Criteria → Evidence mapping

## V2.4 Additions
- Strict iteration budgets enforced by policy-gate (maxIterations) and executor minute accounting
- Fix Generator plugin interface (HTTP) + local heuristic fallback (turn preflight failures into patch revisions)
- RunGraph reports durationSeconds; policy-gate accumulates executorMinutes

## V2.5 Additions
- Exact executor accounting via signed `executor.finished` events (HMAC) to policy-gate
- Persistent storage (Postgres) for zones, runs, audit events (policy-gate + orchestrator)
- Docker Compose includes Postgres; services use PRF_DB_URL

## V2.6 Additions
- Banking-grade VCS auth scaffolding: GitHub App installation tokens + GitLab OAuth token refresh (skeleton)
- Strict host allowlist enforcement (policy-gate + vcs-adapter)
- K8s executor uses Secret refs for tokens (optional) instead of env injection

## V2.7 Additions
- Git clone/push for GitHub using GitHub App installation token (no PAT required)
- GitLab OAuth tokens persisted and rotated in Postgres for API + git operations
- vcs-adapter uses PRF_DB_URL and migrates oauth_tokens table

## V2.8 Additions
- GitHub App private key from file/secret (PRF_GITHUB_APP_PRIVATE_KEY_FILE) instead of env
- Repo allowlist enforcement (policy-gate + vcs-adapter): PRF_ALLOWED_REPOS
- K8s executor: optional OIDC/workload identity mode (no git tokens) skeleton + notes

## V2.9 Additions
- Backend API Zone Template (wedge) with intent schema + patch generator (safe-by-default)
- UI MVP: Zones → Intents → Runs dashboard (create/run/view + audit export link)
- POC Pack docs: VP Eng POC scope + KPIs + demo script

## V3.0 Additions
- KPI Dashboard (API + UI): time-to-first-passing-PR, pass rate, iterations, executor minutes, policy denials
- POC Report Export (API): Markdown + CSV export for VP Eng ROI recap
- Orchestrator analytics endpoints backed by Postgres (falls back to in-memory for dev)

## V3.1 Additions
- SDK Zone Template (expansion): semver/changelog guardrails + docs/examples scaffolding
- Frontend Zone Template (expansion): build/lint/test + bundle-size budget scaffold
- UI Intent presets for Backend API / SDK / Frontend

## V3.2 Additions
- SDK dry-run checks (npm pack / python build / mvn/gradle assemble) as RunGraph targets (sdk_dryrun)
- Frontend bundle check (next/vite dist size) as RunGraph target (bundle_check) with configurable budget
- KPI breakdown by template (backend/sdk/frontend) + report includes template mix

## V3.3 Additions
- Frontend bundle_check is now fail-fast (no silent pass) + improved Next/Vite parsing (JS+CSS)
- SDK release hygiene: CHANGELOG.md auto-scaffold + package metadata checks (name/version/files)
- Zone policy templates updated accordingly

## V3.4 Additions
- SDK CHANGELOG enforcement check (sdk_changelog_check) using intentId marker
- SDK API surface diff (sdk_api_surface) for TS/Node SDKs with baseline + semver guardrail (major required for removals)
- Orchestrator auto-adds these targets for SdkIntent; zone policy and schema updated

## V3.5 Additions
- TS public .d.ts baseline + diff check (sdk_dts_diff) for SDKs (more precise than regex exports)
- Orchestrator adds sdk_dts_diff for SdkIntent; schema + zone policies updated

## V3.6 Additions
- API Extractor guardrail for TS SDKs (sdk_api_extractor) with report markdown attached to PR evidence
- Breaking-change detection uses API Extractor rollup + baseline; requires semverBump=major on removals
- Orchestrator adds sdk_api_extractor for SdkIntent; schema + zone policy + executor updated

## V4.0 Additions (SaaS Ready)
- Control Plane service (multi-tenant SaaS API): tenants, users, API keys, RBAC-lite
- Usage metering + subscription stubs (Stripe-ready) + rate limiting middleware
- Tenant-aware UI (login via API key) + Org selector
- Multi-tenant isolation baseline: namespaces/quotas hooks (K8s), per-tenant budgets/policies
- Webhook ingestion skeleton (GitHub/GitLab) + idempotency

## V4.1 Additions
- Redis-backed rate limiting (control-plane) + tenant header propagation (x-tenant-id)
- Webhook signature verification (GitHub HMAC SHA-256 / GitLab token)
- Tenant partitioning in orchestrator + policy-gate (tenant_id columns + scoped queries)
- Stripe billing wiring stub endpoints (create checkout portal placeholder)

## V4.2 Additions
- Stripe metered billing (real): checkout session + webhook handler + billing portal
- Plan-based quotas enforced in control-plane (runs/month, executor minutes/month)
- Admin console UI pages: usage, limits, api keys, webhook events, billing

## V4.3 Additions
- Stripe metered usage reporting (daily aggregation -> usage records) for executor minutes
- Admin/Member API key roles + revoke keys
- Admin Console UI: keys revoke + usage report trigger

## V4.4 Additions
- User sessions (JWT): email login + role-based access (admin/member) beyond API keys
- Auth header support in UI (Bearer token) + improved login page (email/password)
- Scheduled metered billing worker (daily): aggregates usage + reports to Stripe automatically

## V4.5 Additions
- Webhook worker (BullMQ): verified webhooks -> rules -> auto Intent + Run
- Webhook ruleset management (control-plane + admin UI)
- Tenant header enforcement across vcs-adapter and executor-adapter

## V4.6 Additions
- Webhook event normalization: store provider_event + repo + ref in webhook_events
- Idempotent dispatch: webhook_dispatches table prevents duplicate runs per (idempotency_key, rule)
- Improved webhook worker mapping (push + pull_request) and rule matching
- Admin UI: richer webhook rule editor (zoneId + title + template kind presets)

## V4.7 Additions
- UI polish: Home dashboard, Intent Wizard (no raw JSON), Runs filters + Run detail timeline + status chips + auto-refresh
- Concurrency optimization: split queues (plan/execute/vcs) + per-tenant concurrency limiter (Redis semaphore) + priorities

## V5.0 Additions (Replace GitLab CI first, Zero Friction)
- GitLab Runner Replacement (real): PRF Runner polls GitLab jobs API and executes jobs on PR Factory executor backend
- Trace streaming + artifacts upload (basic)
- Cache + variables (basic) + per-tenant concurrency mapping
- Deployment: docker-compose service + docs for registering runner and migrating with zero YAML changes
