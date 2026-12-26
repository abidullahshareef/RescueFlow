"""Protocol-independent transport tests. No carrier credentials or network."""

import asyncio
from unittest.mock import AsyncMock

import httpx
import pytest

from rescue import transport as t


class SyntheticContract:
    def headers(self, credential, path, op):
        return {"Synthetic": credential, "Example-Key": op.idempotency_key if op else "read"}

    def acknowledgement(self, op, reply):
        return t.Effect.APPLIED if reply.content == b"ack" else t.Effect.UNKNOWN

    def timeline(self, op, reply):
        return {b"found": t.Effect.APPLIED, b"retry": t.Effect.SAFE_REPLAY}.get(
            reply.content, t.Effect.UNKNOWN
        )


@pytest.fixture
def stub(monkeypatch):
    monkeypatch.setattr(t, "_backoff", AsyncMock())
    calls, replies = [], []

    def send(request):
        calls.append(request)
        response = replies.pop(0)
        if isinstance(response, Exception):
            raise response
        return response

    budget = AsyncMock()
    client = t.TMS("synthetic", SyntheticContract(), budget, transport=httpx.MockTransport(send))
    return client, budget, calls, replies


OP = t.Write("SAMPLE123", "reattempt", b"fixture", "persisted-key")


def test_lost_ack_reconciles_without_reposting(stub):
    client, budget, calls, replies = stub
    replies.extend([httpx.ReadTimeout("lost"), httpx.Response(200, content=b"found")])
    auth = AsyncMock(return_value=True)
    assert asyncio.run(client.write(OP, attempts=0, authorize=auth)) is t.Effect.APPLIED
    assert [r.method for r in calls] == ["POST", "GET"]
    auth.assert_awaited_once_with(OP, 1)
    assert budget.reserve.await_count == 2


def test_inconclusive_history_on_restart_is_never_permission(stub):
    client, _, calls, replies = stub
    replies.extend(httpx.Response(200, content=b"unknown") for _ in range(3))
    auth = AsyncMock(return_value=True)
    assert asyncio.run(client.write(OP, attempts=1, authorize=auth)) is t.Effect.UNKNOWN
    auth.assert_not_awaited()
    assert all(r.method == "GET" for r in calls)


def test_safe_replay_retains_payload_and_identity(stub):
    client, _, calls, replies = stub
    replies.extend(
        [httpx.Response(500), httpx.Response(200, content=b"retry"), httpx.Response(200, content=b"ack")]
    )
    auth = AsyncMock(return_value=True)
    assert asyncio.run(client.write(OP, attempts=0, authorize=auth)) is t.Effect.APPLIED
    assert [r.method for r in calls] == ["POST", "GET", "POST"]
    for request in calls[::2]:
        assert request.content == OP.content
        assert request.headers["Example-Key"] == OP.idempotency_key
    assert [call.args[1] for call in auth.await_args_list] == [1, 2]


def test_rechecks_policy_after_proven_absence(stub):
    client, _, calls, replies = stub
    replies.append(httpx.Response(200, content=b"retry"))
    with pytest.raises(t.Unavailable):
        asyncio.run(client.write(OP, attempts=1, authorize=AsyncMock(return_value=False)))
    assert [r.method for r in calls] == ["GET"]


def test_limit_shared_and_deferred(stub):
    client, budget, calls, replies = stub
    replies.append(httpx.Response(429, headers={"Retry-After": "90"}))
    with pytest.raises(t.Deferred) as caught:
        asyncio.run(client.ndr())
    assert 90 <= caught.value.delay <= 91
    budget.block.assert_awaited_once_with("synthetic", 90)
    assert len(calls) == 1


@pytest.mark.parametrize("status", [302, 401, 403])
def test_untrusted_responses_are_terminal(stub, status):
    client, _, calls, replies = stub
    replies.append(httpx.Response(status, headers={"Location": "https://example.invalid"}))
    with pytest.raises(t.Unavailable):
        asyncio.run(client.ndr())
    assert len(calls) == 1


def test_invalid_identifiers_do_not_reach_transport(stub):
    client, _, calls, _ = stub
    for action in (client.shipment("../ndr"), client.pincode("ABCDE")):
        with pytest.raises(ValueError):
            asyncio.run(action)
    assert not calls


def test_retries_read_but_limits_body(stub):
    client, _, calls, replies = stub
    replies.extend([httpx.Response(503), httpx.Response(200, content=b"x" * (t._MAX_BODY + 1))])
    with pytest.raises(t.Unavailable, match="too large"):
        asyncio.run(client.pincode("560001"))
    assert len(calls) == 2
