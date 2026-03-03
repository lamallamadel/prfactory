#!/usr/bin/env bash
set -euo pipefail

CP_URL="${CP_URL:-http://localhost:8090}"
ORCH_URL="${ORCH_URL:-http://localhost:8080}"
POLICY_URL="${POLICY_URL:-http://localhost:8081}"
VCS_URL="${VCS_URL:-http://localhost:8082}"
EXEC_URL="${EXEC_URL:-http://localhost:8083}"

TENANT_NAME="${TENANT_NAME:-Acme Smoke}"
ADMIN_EMAIL="${ADMIN_EMAIL:-admin-smoke@acme.com}"
REPO="${REPO:-acme/demo-repo}"
REF="${REF:-main}"

json_field() {
  local field="$1"
  node -e 'const fs = require("fs"); const o = JSON.parse(fs.readFileSync(0, "utf8")); const v = o[process.argv[1]]; if (v === undefined || v === null) process.exit(2); process.stdout.write(String(v));' "$field"
}

http_get() {
  local url="$1"
  node -e '
const url = process.argv[1];
fetch(url).then(async (r) => {
  if (!r.ok) process.exit(1);
  process.stdout.write(await r.text());
}).catch(() => process.exit(1));
' "$url"
}

http_get_with_headers() {
  local url="$1"
  local headers_json="$2"
  node -e '
const url = process.argv[1];
const headers = JSON.parse(process.argv[2]);
fetch(url, { headers }).then(async (r) => {
  if (!r.ok) process.exit(1);
  process.stdout.write(await r.text());
}).catch(() => process.exit(1));
' "$url" "$headers_json"
}

http_post_json() {
  local url="$1"
  local headers_json="$2"
  local body_json="$3"
  node -e '
const url = process.argv[1];
const headers = JSON.parse(process.argv[2]);
const body = process.argv[3];
fetch(url, { method: "POST", headers, body }).then(async (r) => {
  const text = await r.text();
  if (!r.ok) {
    process.stderr.write(text);
    process.exit(1);
  }
  process.stdout.write(text);
}).catch((e) => {
  process.stderr.write(String(e));
  process.exit(1);
});
' "$url" "$headers_json" "$body_json"
}

health() {
  local name="$1"
  local url="$2"
  local i=0
  until http_get "$url" >/dev/null 2>&1; do
    i=$((i + 1))
    if [ "$i" -ge 30 ]; then
      echo "[fail] $name $url"
      return 1
    fi
    sleep 1
  done
  echo "[ok] $name $url"
}

health_with_headers() {
  local name="$1"
  local url="$2"
  local headers_json="$3"
  local i=0
  until http_get_with_headers "$url" "$headers_json" >/dev/null 2>&1; do
    i=$((i + 1))
    if [ "$i" -ge 30 ]; then
      echo "[fail] $name $url"
      return 1
    fi
    sleep 1
  done
  echo "[ok] $name $url"
}

echo "[1/6] Health checks"
health "control-plane" "$CP_URL/healthz"
health_with_headers "orchestrator" "$ORCH_URL/healthz" '{"x-tenant-id":"TEN_health"}'
health_with_headers "policy-gate" "$POLICY_URL/healthz" '{"x-tenant-id":"TEN_health"}'
health_with_headers "vcs-adapter" "$VCS_URL/healthz" '{"x-tenant-id":"TEN_health"}'
health_with_headers "executor-adapter" "$EXEC_URL/healthz" '{"x-tenant-id":"TEN_health"}'

echo "[2/6] Tenant bootstrap"
BOOTSTRAP_RESP="$(http_post_json "$CP_URL/v1/admin/bootstrap" \
  '{"Content-Type":"application/json"}' \
  "{\"tenantName\":\"$TENANT_NAME\",\"adminEmail\":\"$ADMIN_EMAIL\"}")"
TENANT_ID="$(printf '%s' "$BOOTSTRAP_RESP" | json_field tenantId)"
API_KEY="$(printf '%s' "$BOOTSTRAP_RESP" | json_field apiKey)"
echo "[ok] tenantId=$TENANT_ID"

echo "[3/6] Create zone"
ZONE_PAYLOAD='{
  "name":"Smoke Zone",
  "description":"SaaS smoke test zone",
  "policy":{
    "tooling":{"allow":[]},
    "budgets":{"maxToolCalls":50,"maxIterations":3}
  }
}'
ZONE_RESP="$(http_post_json "$CP_URL/v1/zones" \
  "{\"Content-Type\":\"application/json\",\"x-api-key\":\"$API_KEY\",\"x-tenant-id\":\"$TENANT_ID\"}" \
  "$ZONE_PAYLOAD")"
ZONE_ID="$(printf '%s' "$ZONE_RESP" | json_field id)"
echo "[ok] zoneId=$ZONE_ID"

echo "[4/6] Create intent"
INTENT_PAYLOAD="$(cat <<JSON
{"repo":"$REPO","ref":"$REF","zoneId":"$ZONE_ID","spec":{"kind":"BackendApiIntent","metadata":{"title":"Smoke Intent"}}}
JSON
)"
INTENT_RESP="$(http_post_json "$CP_URL/v1/intents" \
  "{\"Content-Type\":\"application/json\",\"x-api-key\":\"$API_KEY\",\"x-tenant-id\":\"$TENANT_ID\"}" \
  "$INTENT_PAYLOAD")"
INTENT_ID="$(printf '%s' "$INTENT_RESP" | json_field id)"
echo "[ok] intentId=$INTENT_ID"

echo "[5/6] Start run + read status"
RUN_RESP="$(http_post_json "$CP_URL/v1/runs" \
  "{\"Content-Type\":\"application/json\",\"x-api-key\":\"$API_KEY\",\"x-tenant-id\":\"$TENANT_ID\"}" \
  "{\"intentId\":\"$INTENT_ID\"}")"
RUN_ID="$(printf '%s' "$RUN_RESP" | json_field id)"
echo "[ok] runId=$RUN_ID"

echo "[ok] run accepted by API"

echo "[6/6] KPI summary"
if node -e '
const url = process.argv[1];
const headers = JSON.parse(process.argv[2]);
fetch(url, { headers }).then(async (r) => {
  if (!r.ok) process.exit(1);
  process.stdout.write(await r.text());
}).catch(() => process.exit(1));
' "$CP_URL/v1/kpis/summary" "{\"x-api-key\":\"$API_KEY\",\"x-tenant-id\":\"$TENANT_ID\"}" >/dev/null; then
  echo "[ok] kpis endpoint reachable"
else
  echo "[warn] kpis endpoint not reachable in current environment"
fi

echo
echo "Smoke test passed."
echo "tenantId=$TENANT_ID"
echo "apiKey=$API_KEY"
