# Git Workflow

## Branch model
- `main`: integration branch.
- `release/v5.0`: freeze branch (hotfix only).
- `stable/v5.0`: deployment/staging branch pinned to `v5.0-saas-baseline`.
- Feature work: `feat/*`, fixes: `fix/*`, maintenance: `chore/*`.

## Rules
- All V5.1 changes must come from `feat/*` into `main` via PR/MR.
- `scripts/smoke/saas-core.sh` must pass before merge.
- Do not merge directly into `release/*` or `stable/*` except approved hotfixes.

## Local setup
- Enable repository hooks:
  - `git config core.hooksPath .githooks`
- Keep local branch naming aligned with conventions above.
