# SDK Intent Schema (V3.1)

```yaml
apiVersion: agentic.sdlc/v1
kind: SdkIntent
metadata:
  title: "Add pagination helper to SDK"
  labels: ["sdk"]
intent:
  packageName: "@acme/sdk"
  language: "auto"   # auto|ts|python|go|java
  semverBump: "minor" # patch|minor|major
```

V3.1 generates governance artifacts under:
- `.agent/generated/sdk/`
- `.agent/policies/sdk-changelog.md`
- `examples/...`
Optionally adds TS scaffold if repo is Node/TS-like.
