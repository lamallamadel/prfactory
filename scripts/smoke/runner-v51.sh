#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
INFRA_DIR="$ROOT_DIR/infra"

if ! command -v docker >/dev/null 2>&1; then
  echo "[fail] docker not found"
  exit 1
fi

echo "[1/5] Ensure runner profile is up"
(
  cd "$INFRA_DIR"
  docker compose --env-file ../.env --profile core --profile runner up -d --build prf-gitlab-runner >/dev/null
)
echo "[ok] runner container started"

echo "[2/5] Check runner metrics endpoint"
METRICS_OUT=""
for i in $(seq 1 30); do
  if METRICS_OUT="$(
    cd "$INFRA_DIR"
    docker compose --env-file ../.env --profile core --profile runner exec -T prf-gitlab-runner \
      node -e 'fetch("http://127.0.0.1:" + (process.env.METRICS_PORT || "9108") + "/metrics").then(async r => { if(!r.ok) process.exit(2); process.stdout.write(await r.text()); }).catch(() => process.exit(3))'
  )"; then
    break
  fi
  sleep 1
done
[ -n "$METRICS_OUT" ] || { echo "[fail] metrics endpoint not reachable"; exit 1; }

echo "$METRICS_OUT" | grep -q "prf_gitlab_runner_jobs_total" || { echo "[fail] missing jobs_total metric"; exit 1; }
echo "$METRICS_OUT" | grep -q "prf_gitlab_runner_job_duration_seconds" || { echo "[fail] missing duration metric"; exit 1; }
echo "$METRICS_OUT" | grep -q "prf_gitlab_runner_queue_wait_seconds" || { echo "[fail] missing queue_wait metric"; exit 1; }
echo "$METRICS_OUT" | grep -q "prf_gitlab_runner_poll_errors_total" || { echo "[fail] missing poll_errors metric"; exit 1; }
echo "[ok] metrics exposed"

echo "[3/5] Check Redis connectivity signal in logs"
LOGS="$(
  cd "$INFRA_DIR"
  docker compose --env-file ../.env --profile core --profile runner logs --since 2m prf-gitlab-runner
)"
if echo "$LOGS" | grep -Eq "EAI_AGAIN|ECONNREFUSED"; then
  echo "[warn] runner has recent connectivity errors to redis or dns"
else
  echo "[ok] no recent redis/dns connectivity errors in runner logs"
fi

echo "[4/5] Check required env presence (masked)"
TOKEN_STATE="$(grep '^GITLAB_RUNNER_TOKEN=' "$ROOT_DIR/.env" | cut -d= -f2- | sed 's/ //g')"
URL_STATE="$(grep '^GITLAB_URL=' "$ROOT_DIR/.env" | cut -d= -f2- | sed 's/ //g')"
if [ -z "$TOKEN_STATE" ] || [ -z "$URL_STATE" ]; then
  echo "[fail] GITLAB_URL or GITLAB_RUNNER_TOKEN missing in .env"
  exit 1
fi
echo "[ok] gitlab url/token configured"

echo "[5/5] Evidence summary"
echo "runner_metrics: ok"
echo "runner_logs_checked: ok"
echo "gitlab_env_present: ok"
echo "Note: real GitLab pipeline evidence (job URL + artifact link) must be captured from an actual pipeline run."
