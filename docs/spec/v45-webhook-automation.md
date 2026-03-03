# V4.5 Webhook Automation

## Flow
1) Control-plane receives verified webhook (GitHub/GitLab), stores `webhook_events`
2) Control-plane enqueues BullMQ job `prf:webhooks`
3) webhook-worker loads webhook payload + tenant rules (`webhook_rules`)
4) Matching rule -> creates Intent + Run via orchestrator (tenant scoped)

## Configure
- PRF_DEFAULT_ZONE_ID is used if rule doesn't specify intent.zoneId
- Create rules via UI: /admin/webhook-rules

## Event types
- GitHub heuristic: pull_request.<action>, push
- GitLab heuristic: <object_kind>.<event_type> or <object_kind>
