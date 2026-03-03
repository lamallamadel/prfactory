# Contributing
- Keep tools typed and allowlisted.
- Do not add a raw shell execution tool in V1.
- Any new tool requires:
  1) JSON schema in `schemas/tools/`
  2) policy updates in zone templates
  3) audit logging

## Coding standards
- Prefer small, testable functions
- All external calls must go through adapters
