# V2.1 Additions (Cumulative)

## End-to-end flow
Plan includes:
- `repoWriteInput` (patch + push agent branch)
- `runGraphInput` (preflight on agent branch)
- `openPrInput` (PR/MR creation)

Worker executes in order with policy authorization:
1) RepoWrite -> POST /v1/vcs/repo-write
2) RunGraph -> POST /v1/executor/run-graph
3) OpenPR -> POST /v1/vcs/open-pr

## Real RepoRead/RepoWrite
VCS adapter clones repo to a temp directory and uses `git apply` + `git push`.

Hardening notes:
- Replace PAT with app-based short-lived tokens
- Allowlist hosts and repos
- Enforce path denylist in policy gate (V2.2 adds server-side denylist enforcement)

## K8s backend
Now waits for job completion and returns pod logs.
TODO: implement clone and real build/test commands per profile.
