#!/usr/bin/env bash
# Start a separate local-only sandbox. Never inherit a provider or private database.
set -euo pipefail
cd "$(dirname "$0")/.."
unset RESCUE_SECRET RESCUE_MODEL_URL RESCUE_MODEL_KEY RESCUE_MODEL_NAME REDIS_URL ENABLE_EVAL RESCUE_ORIGIN
export RESCUE_DEMO=true RESCUE_TENANT=local RESCUE_WORKER=embedded
export DATABASE_URL=sqlite:///demo.db
export NEXT_TELEMETRY_DISABLED=1
api_port=${DEMO_API_PORT:-8100}
web_port=${DEMO_WEB_PORT:-3000}
export API_ORIGIN="http://127.0.0.1:$api_port"
api_pid=
web_pid=
cleanup() {
  if [[ -n "$web_pid" ]]; then kill "$web_pid" 2>/dev/null || true; fi
  if [[ -n "$api_pid" ]]; then kill "$api_pid" 2>/dev/null || true; fi
  wait || true
}
trap cleanup EXIT
trap 'exit 130' INT TERM
(
  cd apps/api
  .venv/bin/alembic upgrade head
  exec .venv/bin/uvicorn rescue.main:app --host 127.0.0.1 --port "$api_port" --no-access-log
) &
api_pid=$!
for _ in {1..90}; do
  kill -0 "$api_pid" || exit 1
  if curl -sf --max-time 2 "$API_ORIGIN/health/ready" | grep -q '"demo":true'; then break; fi
  sleep 1
done
kill -0 "$api_pid"
curl -fsS --max-time 5 "$API_ORIGIN/health/ready" | grep -q '"demo":true'
(
  cd apps/web
  exec node_modules/.bin/next dev --webpack --hostname 0.0.0.0 --port "$web_port"
) &
web_pid=$!
wait -n "$api_pid" "$web_pid"
