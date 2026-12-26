#!/usr/bin/env bash
# Run in a separate checkout or stop the local demo first. Builds production assets.
set -euo pipefail
cd "$(dirname "$0")/.."
unset DATABASE_URL REDIS_URL ENABLE_EVAL RESCUE_ORIGIN RESCUE_SECRET RESCUE_DEMO RESCUE_MODEL_URL RESCUE_MODEL_KEY RESCUE_MODEL_NAME
export NEXT_TELEMETRY_DISABLED=1
export API_ORIGIN=http://127.0.0.1:8111 BASE_URL=http://127.0.0.1:3111
tmpdir=$(mktemp -d)
api_pid=
web_pid=
cleanup() {
  if [[ -n "$web_pid" ]]; then kill "$web_pid" 2>/dev/null || true; fi
  if [[ -n "$api_pid" ]]; then kill "$api_pid" 2>/dev/null || true; fi
  wait || true
  rm -rf -- "$tmpdir"
}
trap cleanup EXIT
trap 'exit 130' INT TERM
(
 cd apps/api
 .venv/bin/ruff check rescue tests
 .venv/bin/pytest -q
)
node --test apps/web/tests/deployment.mjs
pnpm typecheck
pnpm build
(
 cd apps/web
 exec node_modules/.bin/next start -H 127.0.0.1 -p 3111
) &
web_pid=$!
if [[ "${BROWSER:-chromium}" == chromium ]]; then
  bash scripts/check-private.sh
fi
(
 cd apps/api
 export RESCUE_DEMO=true RESCUE_WORKER=embedded DATABASE_URL="sqlite:///$tmpdir/qa.db"
 export RESCUE_SECRET
 RESCUE_SECRET=$(openssl rand -hex 32)
 .venv/bin/alembic upgrade head
 .venv/bin/alembic check
 exec .venv/bin/uvicorn rescue.main:app --port 8111 --no-access-log
) &
api_pid=$!
for _ in {1..90}; do
  kill -0 "$api_pid" "$web_pid" || exit 1
  if curl -fs --max-time 2 "$API_ORIGIN/health/ready" | grep -q '"demo":true' && curl -fs --max-time 2 "$BASE_URL/api/v1/config" | grep -q '"demo":true'; then
    (cd apps/web && AXE=1 node_modules/.bin/playwright test --project="${BROWSER:-chromium}" --reporter="${PW_REPORTERS:-list}")
    exit 0
  fi
  sleep 1
done
echo 'API or Next server failed readiness checks' >&2
exit 1
