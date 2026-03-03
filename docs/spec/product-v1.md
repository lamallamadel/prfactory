# Product Spec V1/V2 compatible — PR Factory

## Goal
Transform an intent spec into a mergeable PR/MR quickly, safely, and repeatably.

## Core Use Cases
1. Feature: create new capability with tests + docs
2. Bugfix: add reproducer test + patch + verify
3. Refactor: behavior-preserving refactor with proof (tests + build)

## Primary KPI
- Time from intent submit → first passing PR (median, P90)

## Guardrails (V1/V2 compatible)
- No prod deploy
- No secrets read
- Only patch-based writes
- Tool allowlists + TTL capabilities
- Immutable audit

## User Journeys
### UI
- Create/select Zone
- Create Intent Spec (guided form)
- Run (shows plan + progress)
- Review PR summary + evidence
- Export audit bundle (JSONL)

### CLI
- `prf init` creates `.agent/` scaffolding
- `prf run` runs a given intent against a repo/ref
- `prf status` shows run/PR status
- `prf audit export` exports witness chain entries

### API
- Create Zone, Intent, Run
- Tool-call mediation endpoints
- Webhooks for VCS events (optional V1/V2 compatible.1)
