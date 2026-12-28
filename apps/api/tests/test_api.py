"""Exercise the HTTP layer and independent synthetic ledger on a fresh database."""

import os
from concurrent.futures import ThreadPoolExecutor
from secrets import token_hex

import pytest
from fastapi.testclient import TestClient

os.environ.update(
    RESCUE_DEMO="true",
    RESCUE_SECRET=token_hex(32),
    RESCUE_WORKER="external",
    DATABASE_URL="sqlite://",
    REDIS_URL="",
    RESCUE_ORIGIN="",
)
from rescue import engine, security, store, worker
from rescue.main import app
from rescue.workflow import ACTIONS, LANG


@pytest.fixture()
def client(tmp_path, monkeypatch):
    from sqlalchemy import create_engine

    test_engine = create_engine("sqlite:///" + str(tmp_path / "test.db"))
    monkeypatch.setattr(store, "db", test_engine)
    monkeypatch.setattr(engine, "infer_hint", no_hint)
    security.buckets.clear()
    store.Base.metadata.create_all(test_engine)
    with store.session() as s:
        s.add(store.Tenant(id=store.SCOPE, seeded=True))
    with store.session(True) as s:
        for role in ("operator", "admin", "viewer"):
            s.add(store.User(name=role, email=role + "@test.invalid", role=role))
        s.add(store.Brand(name="Orbit", languages=list(LANG), actions=ACTIONS))
    with TestClient(app, base_url="http://testserver/api/v1/") as c:
        assert c.post("demo", json={"role": "admin"}).status_code == 200
        yield c
    test_engine.dispose()


async def no_hint(*args):
    return None


def admit(c):
    r = c.post(
        "events/ndr",
        json={
            "source_id": "test",
            "awb": "TEST001",
            "language": "English",
            "reason": "Customer unreachable",
            "brand": "Orbit",
        },
    )
    assert r.status_code == 200, r.text
    return r.json()


def customer(d):
    return "customer/" + d["conversation_id"]


def turn(c, d, text=None, identity=None):
    p = {
        "text": text or d["choices"][0],
        "client_message_id": identity or token_hex(10),
        "version": d["version"],
    }
    r = c.post(customer(d) + "/messages", json=p)
    assert r.status_code == 200, r.text
    return r.json()


def schedule(c):
    d = admit(c)
    for stage in ["date", "slot", "confirm", "pending"]:
        d = turn(c, d)
        assert d["stage"] == stage
    return d


def test_admission_and_duplicate_turn(client):
    a = admit(client)
    assert a == admit(client)
    assert client.get("shipments").json()["total"] == 1
    d = turn(client, a, identity="first")
    assert turn(client, a, identity="first") == d
    x = client.post(customer(a) + "/messages", json={"text": "Other", "client_message_id": "first"})
    assert x.status_code == 409
    assert client.get("overview").json()["contacted"] == 1


def test_recovery_metrics(client):
    path = "overview?hours=24&brand=Orbit"
    assert client.get(path).json()["total"] == 0
    schedule(client)
    pending = client.get(path).json()
    assert pending["total"] == pending["contacted"] == 1
    assert pending["resolved"] == pending["rescued"] == 0
    assert pending["average_minutes"] is None
    assert worker.tick()
    assert not worker.tick()
    final = client.get(path).json()
    assert final["total"] == final["resolved"] == final["rescued"] == 1
    for key in ("contacted", "resolved", "failed"):
        assert sum(b[key] for b in final["buckets"]) == final[key]
    assert sum(row.get("Reattempt set", 0) for row in final["language_outcomes"].values()) == 1
    for lang, row in final["language_outcomes"].items():
        assert sum(row.values()) == final["languages"][lang]
    assert final["failed"] == 0 and final["average_minutes"] >= 0
    assert sum(b["rescued"] for b in final["buckets"]) == 1
    assert final["brands"] == [{"name": "Orbit", "total": 1, "rescued": 1}]
    assert client.get("overview?brand=Other").json()["total"] == 0


def test_lost_acknowledgement(client):
    d = schedule(client)
    op_id, lease, _ = worker.claim()
    worker.demo_dispatch(op_id, lease)
    worker.demo_dispatch(op_id, lease)
    with store.session(True) as s:
        assert len(s.scalars(store.query(store.DemoEffect)).all()) == 1
        s.get(store.Operation, op_id).due = 0
    assert worker.tick()
    worker.reconcile(op_id, lease)
    assert not worker.tick()
    r = client.get(customer(d)).json()
    assert r["state"] == "RESOLVED"
    assert r["outcome"] == "reattempt"
    assert not r["operations"] and not r["timeline"] and r["awb"] != "TEST001"
    assert client.get("overview").json()["rescued"] == 1
    assert len(client.get("shipments/TEST001").json()["operations"]) == 1


def test_policy_race(client):
    d = schedule(client)
    b = client.get("brands").json()[0]
    b["actions"] = []
    assert client.put("brands/Orbit", json=b).status_code == 200
    assert client.put("brands/Orbit", json=b).status_code == 409
    worker.tick()
    assert client.get(customer(d)).json()["state"] == "HUMAN_REVIEW"
    assert client.get("overview").json()["rescued"] == 0


def test_stop_during_dispatch(client):
    d = schedule(client)
    op_id, lease, _ = worker.claim()
    worker.demo_dispatch(op_id, lease)
    stop = turn(client, {**d, "version": 1}, "STOP")
    worker.reconcile(op_id, lease)
    worker.tick()
    after = client.get(customer(d)).json()
    assert after["state"] == "OPTED_OUT"
    assert after["messages"] == stop["messages"]
    assert after["messages"][-1]["text"] == "STOP"


def test_single_owner_and_suspension(client):
    d = admit(client)
    route = "conversations/" + d["conversation_id"]

    def take(_):
        return client.post(route + "/takeover", json={"version": d["version"]}).status_code

    with ThreadPoolExecutor(max_workers=2) as pool:
        assert sorted(pool.map(take, range(2))) == [200, 409]
    d = client.get(route).json()
    ans = turn(client, d, "I have a problem")
    assert ans["state"] == "HUMAN_REVIEW" and ans["messages"][-1]["sender"] == "customer"
    assert (
        client.post(
            route + "/messages",
            json={"text": "Thanks", "client_message_id": "one", "version": ans["version"]},
        ).status_code
        == 200
    )
    d = client.get(route).json()
    assert (
        client.post(route + "/resume", json={"version": d["version"]}).json()["state"]
        == "WAITING_FOR_CUSTOMER"
    )


def test_reminder_and_scope(client):
    d = admit(client)
    with store.session(True) as s:
        s.scalar(store.query(store.Reminder)).due = 0
    worker.tick()
    worker.tick()
    state = client.get(customer(d)).json()
    assert state["state"] == "REMINDER_SENT"
    assert len(state["messages"]) == 2
    assert client.post("demo", json={"role": "viewer"}).status_code == 200
    assert (
        client.post(
            "conversations/" + d["conversation_id"] + "/takeover", json={"version": 2}
        ).status_code
        == 403
    )
    assert client.post("logout", json={}).status_code == 200
    assert client.get("overview").status_code == 401
    assert (
        client.post(
            "demo", json={"role": "admin"}, headers={"Origin": "https://foreign.invalid"}
        ).status_code
        == 403
    )
    assert client.post("/api/eval/conversations", json={}).status_code == 404


def test_private_invitation_and_tenant_fence(client, monkeypatch):
    from rescue import intake

    d = admit(client)
    with store.session(True) as s:
        key = intake.issue(s, d["conversation_id"])
        s.add(store.Tenant(id="other", seeded=True))
    with store.session(True) as s:
        s.add(store.Brand(tenant="other", name="Hidden", languages=["English"], actions=[]))
    assert [b["name"] for b in client.get("brands").json()] == ["Orbit"]
    monkeypatch.setattr(intake, "DEMO", False)
    assert client.get(customer(d)).status_code == 403
    client.base_url = "https://testserver/api/v1/"
    assert client.post("customer/session", json={"token": key}).status_code == 200
    assert client.get(customer(d)).status_code == 200
    assert client.get("customer/unrelated").status_code == 403
    assert client.post("customer/session", json={"token": key}).status_code == 410


def test_unrecognized_dispatch_remains_uncertain(client):
    d = schedule(client)
    oid, _, _ = worker.claim()
    with store.session(True) as s:
        s.get(store.Operation, oid).due = 0
    assert worker.tick()
    assert not worker.tick()
    data = client.get("shipments/TEST001").json()
    assert data["operations"][0]["status"] == "UNCERTAIN"
    assert data["state"] == "HUMAN_REVIEW"
    assert client.get(customer(d)).json()["outcome"] is None


def test_staff_password_and_expiration(client):
    secret = token_hex(16)
    with store.session(True) as s:
        u = s.scalar(store.query(store.User).filter_by(role="viewer"))
        u.password = security.password_hasher.hash(secret)
    assert (
        client.post("login", json={"email": "viewer@test.invalid", "password": "invalid"}).status_code
        == 401
    )
    assert (
        client.post("login", json={"email": "viewer@test.invalid", "password": secret}).json()["role"]
        == "viewer"
    )
    with store.session(True) as s:
        login = s.scalar(store.query(store.Login))
        login.expires = 0
    assert client.get("me").status_code == 401


def test_wake_processes_all_overdue_reminder_batches(client):
    with store.session(True) as s:
        brand = s.scalar(store.query(store.Brand))
        brand.reminder = True
    for i in range(12):
        event = {
            "source_id": f"wake-{i}",
            "awb": f"WAKE{i:04d}",
            "language": "English",
            "reason": "Customer unreachable",
            "brand": "Orbit",
        }
        assert client.post("events/ndr", json=event).is_success
    with store.session(True) as s:
        reminders = s.scalars(store.query(store.Reminder)).all()
        assert len(reminders) == 12
        for reminder in reminders:
            reminder.due = 0
    assert worker.tick()
    assert not worker.tick()
    assert client.get("agents").json()["states"] == {"REMINDER_SENT": 12}
