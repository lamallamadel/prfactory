# V4.3 Metered Billing + Roles

## API key roles
- api_keys now has `role` = admin|member
- admin-only endpoints:
  - billing, limits, api key creation/revoke, usage reporting

## Metered reporting (Stripe usage records)
- Endpoint: POST /v1/admin/usage/report-stripe { day: YYYY-MM-DD }
  - aggregates usage_events into usage_daily
  - reads executor_minute total for that day
  - reports usage via stripe.subscriptionItems.createUsageRecord(action=set)

Notes:
- Your Stripe subscription must include a metered recurring item.
