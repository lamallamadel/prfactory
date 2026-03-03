# V2.7 Additions (Cumulative)

## 1) Git operations without PAT on GitHub
- GitHub App installation tokens are now used for HTTPS git clone/push as well as API calls.
- Configure:
  - PRF_GITHUB_APP_ID
  - PRF_GITHUB_APP_INSTALLATION_ID
  - PRF_GITHUB_APP_PRIVATE_KEY (PEM)

If not set, falls back to PRF_GITHUB_TOKEN.

## 2) GitLab OAuth token persistence + rotation in Postgres
- If OAuth configured, vcs-adapter refreshes tokens and stores them in Postgres:
  - Table: oauth_tokens(provider, access_token, refresh_token, expires_at)
- API calls use Authorization: Bearer <access_token>
- Git HTTPS clone/push uses oauth2:<access_token>.

Requires:
- PRF_DB_URL
- PRF_GITLAB_OAUTH_CLIENT_ID / SECRET / REFRESH_TOKEN (bootstrap)

## 3) Security note
- Prefer mounting GitHub App private key as a file and reading it at runtime (V2.8).
