# Frontend Intent Schema (V3.1)

```yaml
apiVersion: agentic.sdlc/v1
kind: FrontendIntent
metadata:
  title: "Add settings page"
  labels: ["frontend"]
intent:
  framework: "auto"   # react|next|vue|auto
  bundleBudgetKb: 250
```

V3.1 generates governance artifacts under:
- `.agent/generated/frontend/`
- `.agent/policies/frontend-bundle-budget.md`
Optionally adds placeholder `scripts/prf-bundle-check.js` for Node repos.
