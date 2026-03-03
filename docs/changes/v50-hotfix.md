# V5.0 Hotfix Diff Pack

Date: 2026-03-03  
Scope: stabilize SaaS stack boot first, then optional billing, then optional GitLab runner.

## Summary

This pack hardens monorepo Docker behavior, introduces phased compose profiles, separates Docker dev/prod modes, and adds a reproducible SaaS smoke test.

## Changes by Theme

### 1) Monorepo Docker context + phased startup

- Updated [infra/docker-compose.yml](/home/lamal/work/prf-control-plane/infra/docker-compose.yml)
  - Service builds now use monorepo context (`context: ..`) with per-service Dockerfiles.
  - Added profiles:
    - `core`: postgres, redis, control-plane, orchestrator, policy-gate, vcs-adapter, executor-adapter, worker, webhook-worker, ui
    - `billing`: billing-cron
    - `runner`: prf-gitlab-runner
  - Added `ui` service.
  - Dockerfile selection defaults to dev via `${PRF_DOCKERFILE_SUFFIX:-Dockerfile.dev}`.

### 2) Docker dev/prod split

- Added `Dockerfile.dev` for each service:
  - [services/billing-cron/Dockerfile.dev](/home/lamal/work/prf-control-plane/services/billing-cron/Dockerfile.dev)
  - [services/control-plane/Dockerfile.dev](/home/lamal/work/prf-control-plane/services/control-plane/Dockerfile.dev)
  - [services/executor-adapter/Dockerfile.dev](/home/lamal/work/prf-control-plane/services/executor-adapter/Dockerfile.dev)
  - [services/orchestrator/Dockerfile.dev](/home/lamal/work/prf-control-plane/services/orchestrator/Dockerfile.dev)
  - [services/policy-gate/Dockerfile.dev](/home/lamal/work/prf-control-plane/services/policy-gate/Dockerfile.dev)
  - [services/prf-gitlab-runner/Dockerfile.dev](/home/lamal/work/prf-control-plane/services/prf-gitlab-runner/Dockerfile.dev)
  - [services/vcs-adapter/Dockerfile.dev](/home/lamal/work/prf-control-plane/services/vcs-adapter/Dockerfile.dev)
  - [services/webhook-worker/Dockerfile.dev](/home/lamal/work/prf-control-plane/services/webhook-worker/Dockerfile.dev)
  - [services/worker/Dockerfile.dev](/home/lamal/work/prf-control-plane/services/worker/Dockerfile.dev)
- Replaced service `Dockerfile` files with prod build/start flow (build targeted package then run `dist`).
- Added UI Dockerfiles:
  - [apps/ui/Dockerfile.dev](/home/lamal/work/prf-control-plane/apps/ui/Dockerfile.dev)
  - [apps/ui/Dockerfile](/home/lamal/work/prf-control-plane/apps/ui/Dockerfile)

### 3) Runtime/build unblock fixes

- Dagger package/import fix:
  - [services/executor-adapter/package.json](/home/lamal/work/prf-control-plane/services/executor-adapter/package.json)
  - [services/executor-adapter/src/backends/dagger.ts](/home/lamal/work/prf-control-plane/services/executor-adapter/src/backends/dagger.ts)
- Policy/VCS TypeScript/runtime fixes:
  - [services/policy-gate/src/index.ts](/home/lamal/work/prf-control-plane/services/policy-gate/src/index.ts)
  - [services/vcs-adapter/src/db.ts](/home/lamal/work/prf-control-plane/services/vcs-adapter/src/db.ts)
- Added missing type/dev deps for build consistency:
  - [packages/contracts/package.json](/home/lamal/work/prf-control-plane/packages/contracts/package.json)
  - [apps/cli/package.json](/home/lamal/work/prf-control-plane/apps/cli/package.json)
  - `@types/pg` added in service package files using `pg`.

### 4) Smoke tests + backend decision doc

- Added smoke script:
  - [scripts/smoke/saas-core.sh](/home/lamal/work/prf-control-plane/scripts/smoke/saas-core.sh)
- Added backend policy:
  - [docs/spec/executor-backends.md](/home/lamal/work/prf-control-plane/docs/spec/executor-backends.md)

## Verification Commands

```bash
cd /home/lamal/work/prf-control-plane/infra
docker compose --env-file ../.env --profile core build
docker compose --env-file ../.env --profile core up -d

curl -fsS http://localhost:8090/healthz
curl -fsS http://localhost:8080/healthz
curl -fsS http://localhost:8081/healthz
curl -fsS http://localhost:8082/healthz
curl -fsS http://localhost:8083/healthz

cd /home/lamal/work/prf-control-plane
scripts/smoke/saas-core.sh
```

Optional phases:

```bash
docker compose --env-file ../.env --profile billing up -d --build
docker compose --env-file ../.env --profile runner up -d --build
```
