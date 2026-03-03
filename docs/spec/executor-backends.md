# Executor Backends

## Status Matrix

| Backend | Status | Default | Intended Use |
|---|---|---|---|
| `k8s` | Supported | Yes | SaaS core and production-like execution |
| `dagger` | Experimental | No | Local experimentation only |

## Official Decision (V5.0)

- Core SaaS startup must run with `PRF_EXEC_BACKEND=k8s`.
- Dagger must not block SaaS boot.
- GitLab runner replacement is phase 3 and depends on a healthy SaaS core.

## Configuration

Required for the supported path:

```env
PRF_EXEC_BACKEND=k8s
PRF_K8S_NAMESPACE=default
PRF_K8S_NAMESPACE_PREFIX=
```

Optional experimental backend:

```env
PRF_EXEC_BACKEND=dagger
```

If using `dagger`, dependency and API compatibility must be validated before enabling it in shared environments.

## Operational Guidance

1. Bring up `core` profile and verify `/healthz` endpoints.
2. Run SaaS smoke test (`scripts/smoke/saas-core.sh`).
3. Only then enable `billing` and `runner` profiles.
