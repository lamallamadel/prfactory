# Threat Model (V1)

## Primary Threats
1. Prompt injection via untrusted inputs (PR descriptions, logs)
2. Tool poisoning / malicious tool server responses
3. Privilege escalation (agent writing protected branches, accessing secrets)
4. Data exfiltration (logs/audit containing secrets)
5. Supply chain: dependency injection in generated code

## Mitigations (V1)
- No raw shell tool. Only deterministic executor graph targets.
- Tool allowlist + JSON Schema validation for each tool call.
- Path denylist for sensitive folders.
- Capability tokens with TTL + repo+branch scope.
- Redaction rules on logs/audit; PII policy: no ingestion.
- Signed commits + attested run metadata.
- Budget caps to prevent runaway loops / cost blowups.

## Residual Risk (Accepted in V1)
- Code generation may introduce logic bugs; mitigated by unit tests + human review.
- Cold-start for test selection: V1 runs required checks, no PTS skipping.
