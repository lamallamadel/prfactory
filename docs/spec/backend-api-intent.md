# Backend API Intent Schema (V2.9)

Create an intent with:
- `kind: BackendApiIntent`
- `intent.endpoint.path` and `intent.endpoint.method`

Example:

```yaml
apiVersion: agentic.sdlc/v1
kind: BackendApiIntent
metadata:
  title: "Add GET /v1/hello endpoint"
  labels: ["backend-api"]
intent:
  stack:
    language: auto   # auto|node|python|go|java
  endpoint:
    method: GET
    path: /v1/hello
    responseExample:
      message: "hello"
  openapiHint: true
```

V2.9 generates:
- `.agent/generated/backend-api/<intentId>.md`
- (if OpenAPI hinted) `.openapi-snippet.md`
- if Node detected: `src/prf/<intentId>.ts` + unit test placeholder

This is safe-by-default for POCs across diverse repositories.
