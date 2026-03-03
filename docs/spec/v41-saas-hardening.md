# V4.1 SaaS Hardening

## Redis rate limiting
- control-plane uses PRF_REDIS_URL when set.
- Falls back to in-memory limiter for local dev.

## Webhook verification
- GitHub: verifies `x-hub-signature-256` with PRF_GITHUB_WEBHOOK_SECRET
- GitLab: verifies `x-gitlab-token` with PRF_GITLAB_WEBHOOK_TOKEN

## Tenant partitioning
- control-plane propagates `x-tenant-id` to orchestrator and policy-gate.
- orchestrator and policy-gate require `x-tenant-id` and scope DB reads/writes by tenant.

## Stripe stubs
- `/v1/billing/create-portal` placeholder (requires STRIPE_SECRET_KEY + customer id stored)
