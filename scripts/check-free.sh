#!/usr/bin/env bash
# Check the Render startup command, TLS PostgreSQL, sleep and cold restart locally.
set -euo pipefail
cd "$(dirname "$0")/.."
project="rf-free-$(openssl rand -hex 6)"
tmpdir=$(mktemp -d)
cleanup() {
  docker rm -fv "$project-api" "$project-db" >/dev/null 2>&1 || true
  docker network rm "$project" >/dev/null 2>&1 || true
  docker image rm "$project" >/dev/null 2>&1 || true
  rm -rf -- "$tmpdir"
}
trap cleanup EXIT
trap 'exit 130' INT TERM
build=()
if [[ -n ${BUILD_CA_FILE:-} ]]; then build+=(--secret "id=build_ca,src=$BUILD_CA_FILE"); fi
docker build "${build[@]}" -t "$project" -f apps/api/Dockerfile .
docker network create --internal "$project" >/dev/null
export POSTGRES_PASSWORD RESCUE_SECRET RESCUE_ADMIN_PASSWORD DATABASE_URL
POSTGRES_PASSWORD=$(openssl rand -hex 24)
RESCUE_SECRET=$(openssl rand -hex 32)
RESCUE_ADMIN_PASSWORD=$(openssl rand -hex 24)
export RESCUE_ADMIN_EMAIL=qa@example.invalid RESCUE_ORIGIN=https://staff.example.invalid
export RESCUE_DEMO=false RESCUE_WORKER=on_demand PORT=8123
DATABASE_URL="postgresql://postgres:$POSTGRES_PASSWORD@$project-db/postgres?sslmode=require"
openssl req -x509 -newkey rsa:2048 -nodes -keyout "$tmpdir/server.key" -out "$tmpdir/server.crt" \
  -days 1 -subj "/CN=$project-db" 2>/dev/null
docker create --network "$project" --name "$project-db" -e POSTGRES_PASSWORD \
  postgres:17-alpine sh -ec 'chown postgres /server.crt /server.key; chmod 600 /server.key
  exec docker-entrypoint.sh postgres -c ssl=on -c ssl_cert_file=/server.crt -c ssl_key_file=/server.key' >/dev/null
for file in server.key server.crt; do docker cp "$tmpdir/$file" "$project-db:/$file"; done
docker start "$project-db" >/dev/null
for _ in {1..50}; do
  [[ $(docker inspect -f "{{.State.Running}}" "$project-db") == true ]] || exit 1
  if docker exec "$project-db" pg_isready -h 127.0.0.1 -U postgres >/dev/null; then break; fi
  sleep 1
done
start_api() {
  docker run -d --memory=512m --network "$project" --name "$project-api" \
    -e RESCUE_DEMO -e PORT -e RESCUE_ORIGIN -e DATABASE_URL -e RESCUE_WORKER -e RESCUE_SECRET \
    "$@" "$project" python -m rescue.hosted >/dev/null
  for _ in {1..40}; do
    [[ $(docker inspect -f "{{.State.Running}}" "$project-api") == true ]] || exit 1
    if docker exec "$project-api" python -c "import urllib.request; urllib.request.urlopen('http://localhost:8123/health/ready')" 2>/dev/null; then return; fi
    sleep 1
  done
  echo "API did not become ready" >&2
  exit 1
}
verify() {
  docker exec -i -e RESCUE_ADMIN_EMAIL -e RESCUE_ADMIN_PASSWORD "$project-api" python - "$1" <<'PY'
import os, sys, time, httpx
from rescue import store
assert not store.DEMO and not store.SQLITE
def heartbeat():
    with store.session() as s:
        return s.get(store.Tenant,store.SCOPE).heartbeat
with httpx.Client(base_url="http://localhost:8123/api/v1/",headers={"Origin":os.environ["RESCUE_ORIGIN"]}) as c:
    # The readiness check and platform liveness checks must not restart idle polling.
    before=heartbeat()
    if sys.argv[1]=="initial":
        assert before
        for _ in range(12):
            time.sleep(1)
            assert c.get("http://localhost:8123/health/live").is_success
        assert heartbeat()==before
    auth=c.post("login",json={"email":os.environ["RESCUE_ADMIN_EMAIL"],"password":os.environ["RESCUE_ADMIN_PASSWORD"]})
    assert auth.is_success and auth.json()["role"]=="admin"
    # Model TLS termination within the disposable container only.
    c.headers["Cookie"]="rescue_session="+auth.cookies["rescue_session"]
    assert c.get("brands").json()[0]["name"]=="Pilot"
    if sys.argv[1]=="initial":
        event={"source_id":"free-test", "awb":"QA123456", "language":"English", "brand":"Pilot", "reason":"Address issue"}
        assert c.post("events/ndr",json=event).is_success
        for _ in range(20):
            if heartbeat()>before: break
            time.sleep(.25)
        assert heartbeat()>before
    assert c.get("overview").json()["total"]==1
    assert c.get("shipments/QA123456").is_success
    assert c.post("logout",json={}).is_success
    print("Private hosted check passed",sys.argv[1])
PY
}
start_api -e RESCUE_ADMIN_EMAIL -e RESCUE_ADMIN_PASSWORD
verify initial
docker rm -f "$project-api" >/dev/null
start_api
verify restart
