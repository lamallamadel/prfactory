# V4.4 Sessions + Scheduled Billing Cron

## User sessions (JWT)
- POST /v1/users (admin) -> create user (email/password/role)
- POST /v1/session/login -> returns JWT
- GET /v1/session/me -> session introspection

Clients can authenticate using:
- Authorization: Bearer <jwt> (recommended)
- x-api-key (automation)

## Scheduled metered billing
Service: services/billing-cron
- Reports yesterday's executor minutes to Stripe metered subscription item.
- Controlled by:
  - PRF_BILLING_CRON_ENABLED=true
  - PRF_BILLING_CRON_HOUR_UTC=2
