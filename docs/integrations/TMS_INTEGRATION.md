# TMS integration and recovery

**Status — contract review blocked.** The [sandbox documentation](https://d2fx6o52qv8n2b.cloudfront.net/) and pilot archive were inaccessible from the initial workspace (proxy CONNECT 403). The route inventory, pagination, support for idempotency keys and 30 requests per minute per key come from the supplied blueprint. No tenant or key has been created here. The following defines client behavior. No request bodies, authentication headers or response properties have been inferred.

The earlier [v4 transport](https://github.com/abidullahshareef/RescueFlow/blob/64921d8/tms.mjs) and its [sandbox test record](https://github.com/abidullahshareef/RescueFlow/blob/64921d8/docs/verification.md) provide historical examples for the adapter. They used a separate Node.js backend. Recheck the current provider schema, credentials and readback on the Python implementation before enabling dispatch.

## Phase 2 progress

[Transport code](../../apps/api/rescue/transport.py) supports the fixed origin, explicit timeouts, nonredirecting HTTP calls, bounded response sizes, a per-credential Redis budget, Retry-After, read retries and reconciliation before any replay. The [synthetic HTTP tests](../../apps/api/tests/test_transport.py) inject an artificial contract. This transport remains disconnected from the worker while the authentication and evidence mapping are unknown. The [worker](../../apps/api/rescue/worker.py) can verify a synthetic ledger in demo mode. Private operations report an unavailable integration and enter review. Evaluation routes remain separately gated.

## Adapter boundary

Only the Python TMS adapter may call the configured HTTPS origin. Construct paths from validated, encoded segments. Reject redirects and absolute pagination links off origin. Verify TLS and set explicit HTTPX limits. Neither a model nor an evaluator may select a destination. Use separate sandbox and production credentials, data and dispatchers.

| Blueprint route | Purpose | Gate before use |
| --- | --- | --- |
| `GET /v1/ndr` | Initial import, incremental polling, evaluation lookup | Verify page ordering, filters, next-page protocol, end marker, event identity and late arrivals |
| `GET /v1/shipments/{awb}` | Fetch current shipment and reconcile writes | Verify tenant ownership, chronology, completeness, operation correlation and consistency window |
| `GET /v1/pincodes/{pincode}` | Validate a proposed delivery area | Require positive serviceability for the relevant context. A well-formed code alone is insufficient |
| `POST /v1/shipments/{awb}/address` | Correct address | Confirm the exact proposed correction, serviceability and permitted fields |
| `POST /v1/shipments/{awb}/reattempt` | Request another attempt | Revalidate current eligibility, date, local time zone and slot immediately before dispatch |
| `POST /v1/shipments/{awb}/payment-mode` | Request prepaid conversion | Require eligible COD and explicit consent. Conversion does not prove payment |
| `POST /v1/shipments/{awb}/rto` | Request return | Require explicit informed choice, brand permission and shipment eligibility. Silence never authorizes return |
| `POST /v1/shipments/{awb}/opt-out` | Synchronize an existing local contact block | Suppress contact immediately even during a TMS outage |

One confirmed address or payment update does not authorize or imply a subsequent reattempt. Re-read the shipment before any separately authorized follow-up. Disable redirect and any undocumented actions. Do not infer a webhook registration endpoint.

## Verification checklist before first integration

1. Record documentation revision, origin, authentication scheme and tenant creation instructions. Provision an isolated test tenant only through that procedure. Store its key in the deployment secret store.
2. Capture each operation's path, required headers, media type, query parameters, payload fields, nullability, enumerations, status/error bodies, rate semantics and example responses in redacted fixtures. Confirm the **scope, spelling, format and lifetime** of the idempotency mechanism, especially replay after a dropped response.
3. Verify which identifiers join NDRs, shipments and timeline entries. Confirm how to detect an operation that is accepted but still pending. If evidence is insufficient for safe recovery, disable automatic replay of ambiguous writes.
4. Generate or hand-map strict transport DTOs from that version, test them against the sandbox, then lift each route's gate separately. Quarantine new reason codes and incompatible responses. Never silently coerce an unknown value into success.
5. Verify the evaluation key can read the supplied AWB's matching NDR. Use a documented filter where available, otherwise traverse pages. Ambiguous matches require a verified latest-active rule. Return an error if ownership or identity cannot be established.

## Dispatch policy

The operation ID, immutable request fingerprint and one persisted idempotency key identify one logical write through all attempts. Check credential scope on every call, including reconciliation. Evaluation uses the session's encrypted key reference exclusively. Expired or missing secrets block work and raise a sanitized error.

- Across all processes and tenants, serialize admissions with an atomic Redis sliding window keyed by HMAC of the actual credential. Grant at most 30 starts in any rolling 60 seconds, including reads, retries, reconciliation and evaluation. Use Redis time, unique admission IDs and bounded expiry. After limiter state loss hold traffic for a full window. Fail closed on Redis errors. Give reconciliation and foreground work priority over polling without starving delayed jobs.
- Proposed pilot defaults are 3 s connect, 5 s write, 10 s read and a hard 15 s wall-clock ceiling per HTTP call. Cap each logical operation at four dispatch attempts and each reconciliation cycle at three reads. Persist counters and next eligible time. Use full jitter from zero to min(30 s, 2^retry seconds). For 429, block that credential until at least the server's Retry-After delta or HTTP-date. If absent or invalid, wait at least 60 s. Never sleep while holding a DB transaction.
- A 2xx status alone cannot confirm a business operation. Require documented final success tied to this AWB and action. Accepted or malformed acknowledgements enter reconciliation. An address change is distinct from a delivered parcel.
- For documented validation failures, record a safe reason and request corrected information when appropriate. Authentication or authorization failures suspend the affected credential. Missing shipments, stale state and payload conflicts require a fresh read or human review. Retry reads on transport errors, 429 and transient 5xx within budget.
- Retry a write directly only after a proven pre-send failure or a documented no-effect refusal such as a verified rate rejection. A timeout, broken connection after dispatch, ambiguous rejection, 5xx or expired dispatch lease may hide a successful write. Mark it uncertain before any further write to that shipment.

## Acknowledgement lost after a reattempt

```mermaid
sequenceDiagram
    participant W as Worker
    participant D as PostgreSQL
    participant T as TMS
    W->>D: Claim operation and persist dispatch marker
    W->>T: Reattempt with existing key K
    T--xW: Response lost
    W->>D: Record uncertainty and schedule read
    W->>T: Read shipment and timeline under same credential
    alt Matching final effect proven
        W->>D: Commit confirmed effect, timeline and eligible reply
    else Non-application proven and replay safe
        W->>D: Recheck policy and schedule original operation with K
    else Evidence incomplete or contradictory
        W->>D: Hold writes and route to human review
    end
```

Match on provider operation identity where supported, plus expected effect and shipment. An unrelated attempt on the same day is insufficient. Timeline absence alone is inconclusive. Retry only after definitive evidence of non-application, valid original authorization and an unexpired replay guarantee. Otherwise continue bounded read-only reconciliation, then hold for review. Never change the payload under an existing key or issue a replacement key to clear a conflict.

**Acceptance gate.** A simulated provider applies a write, drops its reply, then returns conclusive evidence. Assert exactly one write, one confirmed operation, a trace of every attempt and at most one eligible confirmation. Repeat with stale evidence, takeover, STOP and key expiry. None may trigger a blind second write. See [worker coordination](../architecture/BACKEND_SPEC.md) and [test strategy](../testing/TEST_STRATEGY.md).
