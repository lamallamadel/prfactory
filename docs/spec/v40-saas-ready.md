# V4.0 SaaS Ready

## Control Plane (services/control-plane)
Purpose: SaaS enforcement boundary.
- Multi-tenant entities: tenants, users, api_keys
- Subscription stubs: subscriptions table (Stripe-ready)
- Usage metering: usage_events + summary endpoint
- Rate limiting: per-tenant in-memory limiter (replace with Redis)
- Webhook ingestion: idempotent storage of webhook payloads

## Auth model
- Client sends `x-api-key` header to control-plane.
- Control-plane resolves tenant_id and applies rate limiting.
- Control-plane proxies to orchestrator/policy-gate endpoints.

## Production hardening checklist (next)
- Replace in-memory limiter with Redis
- Add JWT user sessions (SSO) + RBAC
- Tenant-level data partitioning inside orchestrator/policy-gate (not only at gateway)
- Stripe billing integration (metered billing)
- Webhook signature verification (GitHub/GitLab)
