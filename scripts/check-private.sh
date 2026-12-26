#!/usr/bin/env bash
# Use a production Next build pointed at loopback, with disposable private storage.
set -euo pipefail
cd "$(dirname "$0")/../apps/api"
unset REDIS_URL ENABLE_EVAL RESCUE_MODEL_URL RESCUE_MODEL_KEY RESCUE_MODEL_NAME
port=${1:-8111}
export RESCUE_ORIGIN="http://127.0.0.1:${2:-3111}" RESCUE_DEMO=false RESCUE_WORKER=embedded
tmpdir=$(mktemp -d)
cleanup() {
  if [[ -n "${pid:-}" ]]; then kill "$pid" 2>/dev/null || true; wait "$pid" || true; fi
  rm -rf -- "$tmpdir"
}
trap cleanup EXIT
trap 'exit 130' INT TERM
export DATABASE_URL="sqlite:///$tmpdir/private.db" RESCUE_SECRET QA_PASSWORD
RESCUE_SECRET=$(openssl rand -hex 32)
QA_PASSWORD=$(openssl rand -hex 24)
.venv/bin/alembic upgrade head
.venv/bin/python - <<'PY'
import os
from rescue import bootstrap, security, store
bootstrap.init()
with store.session(True) as s:
    s.add(store.User(name="QA", role="admin", email="qa@example.invalid",
                     password=security.password_hasher.hash(os.environ["QA_PASSWORD"])))
    s.add(store.Brand(name="Pilot", languages=["English"], actions=[], reminder=False))
PY
.venv/bin/uvicorn rescue.main:app --host 127.0.0.1 --port "$port" --no-access-log &
pid=$!
for _ in {1..60}; do
  kill -0 "$pid" || exit 1
  if curl -fs --max-time 2 "http://127.0.0.1:$port/health/ready" | grep -q '"demo":false' &&
     curl -fs --max-time 2 "$RESCUE_ORIGIN/api/v1/config" | grep -q '"demo":false'; then
    export RESCUE_WEB_ORIGIN="$RESCUE_ORIGIN"
    API_ORIGIN="http://127.0.0.1:$port" node ../web/check-deployment.mjs --backend
    node ../web/check-deployment.mjs "${GITHUB_SHA:-}"
    node ../web/tests/private.mjs
    exit 0
  fi
  sleep 1
done
echo "Private API or web proxy failed readiness" >&2
exit 1
