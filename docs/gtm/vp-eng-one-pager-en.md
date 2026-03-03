# PR Factory Cloud — VP Engineering One‑pager — 2026-03-03

## Summary
**Intent → mergeable PR in minutes** with deterministic execution, security guardrails, and exportable audit — **without replacing your CI**.

## Problem
- Too many PR iterations (flaky checks, inconsistent standards, late feedback)
- Too much CI spend before a “clean” PR
- Risky automation without governance (agents, scripts, secrets)

## Solution
PR Factory produces a **mergeable PR** from a structured intent using:
- **Deterministic executor** (K8s/Dagger) for build/lint/test/docs + expansions (SDK, Frontend)
- **Policy gate** (zones, allowlists, budgets, JWT capabilities)
- **Witness chain** (JSONL audit) + export (S3/MinIO) + Postgres

## What you get
- PR opened on `agent/*` branch
- PR “Evidence” comment (executed targets + references)
- KPI dashboard (pass rate, time-to-first-pass, executor minutes, denials)
- POC report export (Markdown + CSV)

## Security & Governance
- **Host + repo** allowlists
- Short‑lived tokens (GitHub App / GitLab OAuth), minimal scopes
- Strict budgets (iterations/tool calls/executor minutes)
- SIEM‑ready audit export (hash‑chained JSONL)

## 2‑week POC
**Wedge: Backend API** (expand to SDK/Frontend)
- 2 repos, 10 intents → 10 PRs
- Success: pass-first-time ↑, iterations ↓, CI minutes ↓, AppSec audit validated
- Deliverable: ROI report export + security brief

## CTA
Run a 2‑week POC on 2 repos.
