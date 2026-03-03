# V2.8 Additions (Cumulative)

## 1) GitHub App private key from file
- Use PRF_GITHUB_APP_PRIVATE_KEY_FILE to point to a PEM file.
- vcs-adapter reads file first, then falls back to PRF_GITHUB_APP_PRIVATE_KEY.

## 2) Repo allowlist
- PRF_ALLOWED_REPOS=org/repo,group/project
- Enforced in:
  - policy-gate (tool calls denied)
  - vcs-adapter (API and git operations denied)

## 3) K8s OIDC/workload identity mode (skeleton)
- PRF_K8S_OIDC_MODE=true attempts unauthenticated git clone or ambient credentials.
- For enterprise private repos, pair with internal mirrors or provider-native identity integrations.
