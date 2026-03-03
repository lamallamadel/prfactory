# V2.6 Additions (Cumulative)

## 1) Enterprise VCS authentication scaffolding
### GitHub App (installation token)
- Configure:
  - PRF_GITHUB_APP_ID
  - PRF_GITHUB_APP_INSTALLATION_ID
  - PRF_GITHUB_APP_PRIVATE_KEY (PEM)
- vcs-adapter will mint an installation access token and use it for:
  - PR open
  - comment
  - metadata calls
- Repo clone/push (git) still uses PAT in V2.6; V2.7 will add git over https using installation token.

### GitLab OAuth refresh (skeleton)
- Configure:
  - PRF_GITLAB_OAUTH_CLIENT_ID / SECRET / REFRESH_TOKEN
- vcs-adapter will refresh and use Bearer access token for API calls.
- Persisting refreshed tokens is out of scope for V2.6.

## 2) Host allowlist enforcement
- Set PRF_ALLOWED_HOSTS=github.com,gitlab.com
- policy-gate denies tool calls if provider host not in allowlist.
- vcs-adapter enforces allowlist at startup.

## 3) K8s token delivery via Secret
- Set PRF_K8S_TOKEN_SECRET=<secretName>
- executor-adapter will use envFrom secretRef for initContainer and runner container.
- Secret should contain:
  - PRF_GITHUB_TOKEN and/or PRF_GITLAB_TOKEN
