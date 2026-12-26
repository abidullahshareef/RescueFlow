"""Transport primitives only. No guessed authentication, payload or result contract."""

import asyncio
import hmac
import math
import random
import re
import secrets
import time
from collections.abc import Awaitable, Callable, Mapping
from dataclasses import dataclass
from email.utils import parsedate_to_datetime
from enum import Enum
from typing import Protocol

import httpx
from redis.asyncio import Redis

_ORIGIN = "https://d2fx6o52qv8n2b.cloudfront.net"
_ACTIONS = frozenset({"address", "reattempt", "payment-mode", "rto", "opt-out"})
_TIMEOUT = httpx.Timeout(10, connect=3, write=5, pool=3)
_MAX_BODY = 2_000_000


class Unavailable(Exception):
    """The caller must preserve any outstanding write marker on this error."""


class Deferred(Unavailable):
    def __init__(self, delay: float):
        super().__init__("Schedule later under the same credential")
        self.delay = delay


class Effect(Enum):
    """Evidence provided by a verified adapter. Missing timeline data is UNKNOWN."""

    APPLIED = "applied"
    REJECTED = "definitive rejection"
    SAFE_REPLAY = "proven absent and original idempotency guarantee still valid"
    UNKNOWN = "requires reconciliation"


def _shipment(awb: str) -> str:
    if not re.fullmatch(r"[a-zA-Z0-9_-]{1,80}", awb):
        raise ValueError("Invalid shipment identifier")
    return f"/v1/shipments/{awb}"


@dataclass(frozen=True, repr=False)
class Write:
    """One immutable, already serialized operation from a verified adapter."""

    awb: str
    action: str
    content: bytes
    idempotency_key: str

    def __post_init__(self):
        _shipment(self.awb)
        if self.action not in _ACTIONS:
            raise ValueError("Unsupported write")
        if not isinstance(self.content, bytes) or not self.idempotency_key.strip():
            raise ValueError("Require frozen payload and persisted key")


@dataclass(frozen=True, repr=False)
class Reply:
    status: int
    headers: httpx.Headers
    content: bytes


class Contract(Protocol):
    def headers(self, credential: str, path: str, op: Write | None) -> Mapping[str, str]:
        """Bind verified auth and media type. Writes must include op.idempotency_key."""
        ...

    def acknowledgement(self, op: Write, reply: Reply) -> Effect: ...
    def timeline(self, op: Write, shipment: Reply) -> Effect: ...


class Budget(Protocol):
    async def reserve(self, key: str) -> None: ...
    async def block(self, key: str, seconds: float) -> None: ...


# Use a single Redis key per credential. Missing state incurs one quiet window,
# including after a flush. A guard member stores the absolute cooldown deadline.
_WINDOW = """
local t = redis.call('TIME')
local now = t[1]*1000 + math.floor(t[2]/1000)
local window = 60000
local key = KEYS[1]
local deadline = tonumber(redis.call('ZSCORE',key,'guard')) or now+window
local stop = tonumber(ARGV[1])
if stop > 0 then deadline = math.max(deadline, now+stop) end
redis.call('ZADD',key,deadline,'guard')
redis.call('PEXPIRE',key,math.max(window,deadline-now)+window)
if now < deadline then return deadline-now end
-- Exclude the guard from admission counts inside this atomic script.
redis.call('ZREM',key,'guard')
redis.call('ZREMRANGEBYSCORE',key,'-inf',now-window)
local retry = 0
if redis.call('ZCARD',key) >= 30 then
  local first = redis.call('ZRANGE',key,0,0,'WITHSCORES')
  retry = tonumber(first[2])+window-now
else
  redis.call('ZADD',key,now,ARGV[2])
end
redis.call('ZADD',key,deadline,'guard')
redis.call('PEXPIRE',key,2*window)
return retry
"""


class RedisBudget:
    """Atomic shared rolling limit. Supply the same HMAC secret on every replica."""

    def __init__(self, redis: Redis, secret: bytes):
        if len(secret) < 32:
            raise ValueError("Budget secret too short")
        self._redis = redis
        self._secret = secret

    async def _eval(self, key: str, seconds: float) -> float:
        scope = hmac.digest(self._secret, key.encode(), "sha256").hex()
        try:
            async with asyncio.timeout(3):
                delay = await self._redis.eval(
                    _WINDOW, 1, "rescue:tms:" + scope, math.ceil(seconds * 1000), secrets.token_hex(16)
                )
                return int(delay) / 1000
        except Exception:  # noqa: BLE001 - keep secrets and arbitrary adapter errors out of logs
            raise Unavailable("Shared admission unavailable") from None

    async def reserve(self, key: str) -> None:
        delay = await self._eval(key, 0)
        if delay > 0:
            raise Deferred(delay)

    async def block(self, key: str, seconds: float) -> None:
        await self._eval(key, max(seconds, 0.001))


def retry_after(value: str | None) -> float:
    if value:
        value = value.strip()
        if re.fullmatch(r"[0-9]{1,10}", value):
            return float(value)
        try:
            deadline = parsedate_to_datetime(value)
            if deadline.tzinfo is not None:
                return max(0.0, deadline.timestamp() - time.time())
        except (TypeError, ValueError, OverflowError):
            pass
    return 60.0


async def _backoff(attempt: int):
    await asyncio.sleep(random.uniform(0, min(30, 2**attempt)))


class TMS:
    """One credential per client. Call only from an authorized backend adapter."""

    def __init__(
        self,
        credential: str,
        contract: Contract,
        budget: Budget,
        *,
        transport: httpx.AsyncBaseTransport | None = None,
    ):
        if not credential.strip():
            raise ValueError("Credential required")
        self._credential = credential
        self._contract = contract
        self._budget = budget
        self._transport = transport

    async def _request(
        self, path: str, op: Write | None = None, params: Mapping[str, str] | None = None
    ) -> Reply | None:
        try:
            headers = httpx.Headers(self._contract.headers(self._credential, path, op))
            if not headers or any(
                h in headers
                for h in ("host", "proxy-authorization", "transfer-encoding", "content-length")
            ):
                raise ValueError
        except Exception:  # noqa: BLE001 - keep secrets and arbitrary adapter errors out of logs
            raise Unavailable("Invalid adapter headers") from None
        await self._budget.reserve(self._credential)
        # Per-request client avoids cookies crossing calls. No URL from a page,
        # user input, model output or provider response is ever dereferenced.
        try:
            async with (
                asyncio.timeout(15),
                httpx.AsyncClient(
                    transport=self._transport, follow_redirects=False, timeout=_TIMEOUT, verify=True
                ) as client,
                client.stream(
                    "POST" if op else "GET",
                    _ORIGIN + path,
                    params=params,
                    headers=headers,
                    content=op.content if op else None,
                ) as response,
            ):
                if response.status_code == 429:
                    delay = retry_after(response.headers.get("Retry-After"))
                    await self._budget.block(self._credential, delay)
                    raise Deferred(delay + random.uniform(0, 1))
                if 300 <= response.status_code < 400:
                    raise Unavailable("TMS redirect refused")
                if response.status_code in (401, 403):
                    raise Unavailable("TMS credential rejected")
                data = bytearray()
                async for chunk in response.aiter_bytes():
                    if len(data) + len(chunk) > _MAX_BODY:
                        raise Unavailable("TMS response too large")
                    data.extend(chunk)
                return Reply(response.status_code, response.headers, bytes(data))
        except (TimeoutError, httpx.HTTPError):
            return None

    async def _read(
        self, path: str, params: Mapping[str, str] | None = None, attempts: int = 3
    ) -> Reply:
        for i in range(attempts):
            if i:
                await _backoff(i - 1)
            reply = await self._request(path, params=params)
            if reply and 200 <= reply.status < 300:
                return reply
            if reply and reply.status < 500 and reply.status != 408:
                break
        raise Unavailable("Read failed")

    async def ndr(self, params: Mapping[str, str] | None = None) -> Reply:
        """Fetch a single page. The verified adapter owns cursor parsing."""
        return await self._read("/v1/ndr", params)

    async def shipment(self, awb: str) -> Reply:
        return await self._read(_shipment(awb))

    async def pincode(self, pin: str) -> Reply:
        if not re.fullmatch(r"[1-9][0-9]{5}", pin):
            raise ValueError("Invalid PIN")
        return await self._read(f"/v1/pincodes/{pin}")

    async def reconcile(self, op: Write) -> Effect:
        """Read only. An inaccessible or inconclusive timeline cannot prove absence."""
        for i in range(3):
            if i:
                await _backoff(i - 1)
            reply = await self._request(_shipment(op.awb))
            if reply and 200 <= reply.status < 300:
                evidence = self._contract.timeline(op, reply)
                if evidence in (Effect.APPLIED, Effect.SAFE_REPLAY, Effect.REJECTED):
                    return evidence
            elif reply and reply.status < 500:
                break
        return Effect.UNKNOWN

    async def write(
        self, op: Write, *, attempts: int, authorize: Callable[[Write, int], Awaitable[bool]]
    ) -> Effect:
        """Resume with persisted attempt count. The callback must atomically check
        policy and record the next dispatch marker before returning True.
        """
        if not 0 <= attempts <= 4:
            raise ValueError("Invalid dispatch count")
        if attempts:
            evidence = await self.reconcile(op)
            if evidence is not Effect.SAFE_REPLAY:
                return evidence
        for i in range(attempts, 4):
            if i:
                await _backoff(i - 1)
            if not await authorize(op, i + 1):
                raise Unavailable("Dispatch not authorized")
            reply = await self._request(_shipment(op.awb) + "/" + op.action, op)
            if reply and 200 <= reply.status < 300:
                evidence = self._contract.acknowledgement(op, reply)
                if evidence in (Effect.APPLIED, Effect.REJECTED):
                    return evidence
            # A lost response, nonfinal status or error is always ambiguous.
            evidence = await self.reconcile(op)
            if evidence is not Effect.SAFE_REPLAY:
                return evidence
        return Effect.UNKNOWN
