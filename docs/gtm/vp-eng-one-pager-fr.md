# PR Factory Cloud — One‑pager (VP Engineering) — 2026-03-03

## Résumé
**Intent → PR mergeable en minutes**, avec exécution déterministe, guardrails sécurité, et audit exportable — **sans remplacer votre CI**.

## Problème
- Trop d’itérations PR (CI flakey, conventions non uniformes, feedback tardif)
- Trop de minutes CI brûlées avant d’obtenir un PR “clean”
- Automatisation risquée sans gouvernance (agents, scripts, secrets)

## Solution
PR Factory produit un PR **mergeable** à partir d’une intention structurée, en s’appuyant sur :
- **Executor déterministe** (K8s/Dagger) pour build/lint/test/docs + expansions (SDK, Frontend)
- **Policy gate** (zones, allowlists, budgets, capabilities JWT)
- **Witness chain** (audit JSONL) + export S3/MinIO + DB Postgres

## Ce que vous obtenez
- PR automatique sur branch `agent/*`
- Commentaire PR “Evidence” (targets exécutés + références)
- KPI dashboard (pass rate, time-to-first-pass, minutes executor, denials)
- Export POC report (Markdown + CSV)

## Sécurité & Gouvernance
- Allowlist **host + repo**
- Tokens courts (GitHub App / GitLab OAuth), scopes minimaux
- Budgets stricts (iterations/tool calls/executor minutes)
- Audit SIEM-ready (export JSONL hash‑chain)

## POC (2 semaines)
**Wedge : Backend API** (puis expansion SDK/Frontend)
- 2 repos, 10 intents → 10 PRs
- Success: pass-first-time ↑, itérations ↓, minutes CI ↓, audit validé AppSec
- Deliverable : rapport ROI (export) + security brief

## CTA
Lancer un POC 2 semaines sur 2 repos.
