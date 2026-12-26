#!/usr/bin/env bash
# A throwaway stack with its own project name, private volume and loopback port.
set -euo pipefail
cd "$(dirname "$0")/.."
export POSTGRES_PASSWORD RESCUE_SECRET RESCUE_ORIGIN RESCUE_DEMO=true WEB_PORT=${CHECK_PORT:-3300}
POSTGRES_PASSWORD=$(openssl rand -hex 32)
RESCUE_SECRET=$(openssl rand -hex 32)
RESCUE_ORIGIN="http://127.0.0.1:$WEB_PORT"
export COMPOSE_PROJECT_NAME="rescue-check-$(openssl rand -hex 6)"
compose=(docker compose -f compose.yaml)
if [[ -n ${BUILD_CA_FILE:-} ]]; then compose+=(-f compose.build-ca.yaml); fi
"${compose[@]}" config --quiet
"${compose[@]}" build api web
cleanup() { "${compose[@]}" down --volumes; }
trap cleanup EXIT
if ! "${compose[@]}" up --no-build --wait --wait-timeout 180; then
  "${compose[@]}" logs --tail=25 migrate api web worker
  exit 1
fi
curl -fsS --retry 5 --retry-all-errors --retry-max-time 30 "$RESCUE_ORIGIN/dashboard" -o /dev/null
"${compose[@]}" exec -T api alembic check
python3 - <<'PY'
import json
import os
import time
from http.cookiejar import CookieJar
from urllib.request import HTTPCookieProcessor, Request, build_opener

origin = os.environ['RESCUE_ORIGIN']
client = build_opener(HTTPCookieProcessor(CookieJar()))
def request(path, body=None):
    headers = {'Origin':origin, 'Content-Type':'application/json'}
    data = json.dumps(body).encode() if body else None
    return client.open(Request(origin+'/api/v1/'+path, data, headers), timeout=15)
def read(path, body=None):
    with request(path,body) as response:
        return json.load(response)

assert read("config")["demo"]
login = read("demo", {"role":"admin"})
assert login["demo"] and login["role"] == "admin"
assert read("shipments")["total"] == 1900
for _ in range(15):
    if read("agents")["worker_at"]:
        break
    time.sleep(1)
else:
    raise RuntimeError("No worker heartbeat")
with request("events") as response:
    assert response.readline().startswith(b"id: ")
print("Ready with PostgreSQL, Redis, migrations, worker heartbeat, authenticated queue and event stream")
PY
