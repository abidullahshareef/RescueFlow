"""Exercise the private startup configuration outside the demo test interpreter."""

import os
import subprocess
import sys
from pathlib import Path
from secrets import token_hex


def test_private_boundaries(tmp_path):
    root = Path(__file__).resolve().parents[1]
    env = {
        key: value
        for key, value in os.environ.items()
        if not key.startswith("RESCUE_") and key not in {"REDIS_URL", "DATABASE_URL", "ENABLE_EVAL"}
    }
    env.update(
        DATABASE_URL=f"sqlite:///{tmp_path}/private.db",
        RESCUE_ORIGIN="https://staff.example.invalid",
        RESCUE_SECRET=token_hex(32),
        RESCUE_WORKER="external",
        ENABLE_EVAL="true",
    )
    for args in (["-m", "alembic", "upgrade", "head"], ["-m", "tests.test_private"]):
        subprocess.run([sys.executable, *args], cwd=root, env=env, check=True, timeout=60)


def check_private_api():
    from fastapi.testclient import TestClient

    from rescue import intake, security, store
    from rescue.main import app

    # Fail when an operation is added without a corresponding private-mode check.
    observed = set()

    @app.middleware("http")
    async def record(request, call_next):
        response = await call_next(request)
        route = request.scope.get("route")
        if route:
            observed.add((request.method, route.path))
        return response

    origin = "https://staff.example.invalid"
    with TestClient(app, base_url=origin + "/api/v1/", headers={"Origin": origin}) as c:
        assert c.get(origin + "/health/live").json() == {"status": "ok"}
        assert c.get(origin + "/health/ready").json() == {"status": "ready", "demo": False}
        # Successful SSE delivery is tested through the running Next proxy in check-private.sh.
        assert c.get("events").status_code == 401
        assert c.get("config").json() == {"demo": False, "user": None}
        assert c.post("demo", json={"role": "admin"}).status_code == 404
        assert c.get("shipments").status_code == 401
        staff = {"email": "admin@example.invalid", "password": token_hex(24)}
        with store.session(True) as s:
            s.add(
                store.User(
                    name="QA",
                    role="admin",
                    email=staff["email"],
                    password=security.password_hasher.hash(staff["password"]),
                )
            )
            s.add(store.Brand(name="Pilot", languages=["English"], actions=[], reminder=False))
        assert (
            c.post("login", json=staff, headers={"Origin": "https://other.invalid"}).status_code == 403
        )
        assert c.post("login", json={**staff, "password": "wrong"}).status_code == 401
        result = c.post("login", json=staff)
        assert result.status_code == 200
        assert all(
            flag in result.headers["set-cookie"] for flag in ("Secure", "HttpOnly", "SameSite=strict")
        )
        assert c.get("me").json()["role"] == "admin"
        assert c.get("shipments").json()["total"] == 0
        policy = c.get("brands").json()[0]
        assert (
            c.put("brands/Pilot", json={**policy, "tone": "formal"}).json()["version"]
            == policy["version"] + 1
        )
        assert c.get("overview").json()["total"] == 0
        event = {
            "awb": "TST9001",
            "source_id": "private-check",
            "language": "English",
            "reason": "Customer unreachable",
            "brand": "Pilot",
        }
        result = c.post("events/ndr", json=event)
        assert result.status_code == 200
        cid = result.json()["conversation_id"]
        conversation = "conversations/" + cid
        assert c.get("shipments/TST9001").json()["conversation_id"] == cid
        assert c.get(conversation).json()["awb"] == "TST9001"
        assert c.get("customer/" + cid).status_code == 403
        with store.session(True) as s:
            raw = intake.issue(s, cid)
        assert c.post("customer/session", json={"token": raw}).status_code == 200
        assert c.post("customer/session", json={"token": raw}).status_code == 410
        d = c.get("customer/" + cid).json()
        assert d["awb"].endswith("9001") and "TST" not in d["awb"]
        assert all(not d[k] for k in ["operations", "timeline", "suggestion"])

        def send(path, text, version):
            response = c.post(
                path + "/messages",
                json={"text": text, "client_message_id": token_hex(10), "version": version},
            )
            assert response.status_code == 200
            return response.json()

        d = send("customer/" + cid, "I need a human", d["version"])
        d = c.post(conversation + "/takeover", json={"version": d["version"]}).json()
        assert d["owner"] == "QA"
        d = send(conversation, "I can help.", d["version"])
        assert c.get("customer/" + cid).json()["messages"][-1]["text"] == "I can help."
        d = c.post(conversation + "/resume", json={"version": d["version"]}).json()
        assert d["owner"] is None
        d = send("customer/" + cid, "STOP", d["version"])
        assert d["state"] == "OPTED_OUT"
        assert c.get("agents").json()["states"] == {"OPTED_OUT": 1}
        assert "Operator reply" in {item["title"] for item in c.get("audit").json()}
        stats = c.get("overview?brand=Pilot&hours=24").json()
        assert stats["total"] == stats["contacted"] == 1 and stats["rescued"] == 0
        key = token_hex(16)
        result = c.post(
            origin + "/api/eval/conversations", json={"awb": event["awb"], "tms_api_key": key}
        )
        assert result.status_code == 503 and key not in result.text
        result = c.post(origin + "/api/eval/" + conversation + "/messages", json={"text": "hello"})
        assert result.status_code == 503
        assert c.post("logout", json={}).is_success
        assert c.get("me").status_code == 401
        operations = {
            (method.upper(), path)
            for path, methods in app.openapi()["paths"].items()
            for method in methods
        }
        assert operations == observed, operations - observed


if __name__ == "__main__":
    check_private_api()
