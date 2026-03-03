# V4.2 Billing + Quotas (SaaS)

## Quotas
Enforced in control-plane:
- runs_per_month (usage_events: run_started)
- executor_minutes_per_month (usage_events: executor_minute)

Endpoint:
- GET /v1/limits -> {limits, usage, window}

## Stripe
Endpoints:
- POST /v1/billing/checkout {planId} -> Checkout URL
- POST /v1/billing/portal -> Billing Portal URL
- POST /v1/webhooks/stripe -> Stripe webhook handler

Notes:
- Plans are stored in table `plans` and seeded with defaults.
- To enable checkout, set `plans.price_id` per plan in DB.
