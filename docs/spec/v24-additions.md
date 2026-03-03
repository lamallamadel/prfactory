# V2.4 Additions (Cumulative)

## 1) Strict budgets in policy-gate
- `maxIterations` enforced server-side based on ToolInvokeRequest.meta.iteration
- `maxExecutorMinutes` enforced server-side via accumulated ToolInvokeRequest.meta.executorMinutes

## 2) Fix Generator plugin interface
- Orchestrator calls external fixer if `PRF_FIXER_URL` is set:
  - POST {PRF_FIXER_URL}/v1/fix
- Fallback heuristic captures failure context into `.agent/debug/*`

## 3) Executor duration accounting
- executor-adapter returns `durationSeconds` for all backends (stub/dagger/k8s)
- worker converts to `executorMinutes` and reports to policy-gate on subsequent tool calls
