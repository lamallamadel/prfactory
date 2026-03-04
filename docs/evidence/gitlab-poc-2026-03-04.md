# GitLab Runner POC Evidence (V5.1)

Date: 2026-03-04  
Branch: `fix/executor-adapter-ts-green`  
Goal: prove PRF runner replacement keeps GitLab UX for logs, artifacts, and cache.

## Pipeline Setup

- GitLab project URL: `<fill>`
- CI file used: `.gitlab/ci/poc-runner-cache-artifacts.yml`
- Runner tags (if any): `<fill>`
- Commit SHA tested: `<fill>`

## Runs

### Run 1 (expected `cache_miss` + `cache_store`)

- Pipeline URL: `<fill>`
- Job URL `prime_cache_and_artifact`: `<fill>`
- Job URL `verify_cache_and_artifact`: `<fill>`
- Artifact link visible on GitLab job page: `<fill>`
- Runner trace evidence:
  - `cache_miss key=...`: `<paste line>`
  - `cache_store key=...`: `<paste line>`

### Run 2 (expected `cache_hit`)

- Pipeline URL: `<fill>`
- Job URL `prime_cache_and_artifact`: `<fill>`
- Job URL `verify_cache_and_artifact`: `<fill>`
- Artifact link visible on GitLab job page: `<fill>`
- Runner trace evidence:
  - `cache_hit key=...`: `<paste line>`
  - `cache_store key=...` or skip reason: `<paste line>`

## Acceptance Summary

- Logs stream in real time in GitLab job UI: `yes/no`
- Artifacts downloadable from GitLab job page: `yes/no`
- Cache behavior proven across runs: `yes/no`
- Notes / known limitations: `<fill>`
