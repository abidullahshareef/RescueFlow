# Backend responsibilities and execution

**Proposal.** One Python package supports a FastAPI process and an independently supervised worker process. Both call the same use cases. PostgreSQL owns all durable work. Redis coordinates transient request budgets. This keeps a queued action and its authorization in one commit and avoids a database-to-broker dual write. The cost is indexed polling, cleanup and careful lease handling. Measure backlog before adding another queue.

## Boundaries

| Module | Owns | May call |
| --- | --- | --- |
| API | Pydantic validation, safe errors, command IDs, HTTP deadlines, SSE lifecycle | Identity, use cases, read models |
| Identity and access | Sessions, tenant, brand and conversation scope, authorization, credential references | Trusted identity provider, secret storage, user repository |
| Ingestion | Verified webhook admission, polling page checkpoints, normalization, duplicate detection | Identity, TMS read port, shipment service |
| Shipments | Snapshot freshness, NDR history, timeline, eligibility facts | Shipment repository, transaction-bound event writer |
| Conversations | Versioned state, turn sequencing, suppression, reminders, human assignment | Policy, shipment and conversation repositories, event writer |
| Agent orchestration | Redaction, interpretation, validated proposals, localized response drafts | Model interface, policy, read-only facts, conversation commands |
| Policy | Deterministic permission, freshness, confirmation and consent decisions | Immutable typed inputs only |
| Action executor | Authorized operation creation, final checks, dispatch, outcome reconciliation | Policy, repositories, TMS adapter, conversation commands |
| TMS adapter | Wire mapping, credential-bound HTTPS, classified errors, rate admission | HTTPX, Redis, credential resolver |
| Notifications | Web message availability, channel eligibility, receipts and SSE invalidations | Conversation commands and authorized read models |
| Worker | Claim, schedule, retry, reclaim leases and surface dead jobs | Registered use cases. No domain rules in the scheduler |
| Analytics | Tenant-scoped aggregate queries and cohort cutoffs | Read-only views over events, outcomes and costs |
| Audit | Append-only business and access evidence, safe trace identifiers | Transaction-bound writer, sanitized telemetry sink |

Keep HTTP, database and model SDK types out of policy. Use SQLAlchemy 2 sessions per unit of work, Alembic migrations and explicit commit boundaries. Validate every transport DTO independently of the domain model. Never pass an ORM row directly to the browser.

## Intake and ownership

1. Derive the tenant from verified authentication. Reject unsigned or unverifiable webhooks until the sandbox defines verifiable delivery identity and authentication. Verify the raw bounded body before parsing. Persist a durable inbox entry before acknowledging. A repeated identity with the same digest reuses its result. Divergent content under one identity triggers quarantine and an audit.
2. Poll with a lease per feed, independent of dashboard activity. Read pages outside transactions. Validate and persist an entire page or durably quarantine its invalid items before advancing the checkpoint by compare-and-swap. Detect repeating page markers and surface stalled scans. On restart resume from the last committed boundary. Until stable increment semantics are verified, use bounded full sweeps with deduplication.
3. Both transports call one ingest use case. Lock the matched shipment and insert the event under a shared provider identity. A delivery ID only identifies a transport envelope. Never merge all attempts for one AWB. If no reliable event identity exists, quarantine for review. Preserve older facts without regressing newer state.
4. Commit a new eligible event, conversation, initial state history, timeline, audit and unique opening job together. Skip duplicate work on conflict. For overlapping cases preserve the later event and route to review. The worker rechecks ownership, contact eligibility and policy before opening a conversation, even when no client is connected.
5. Accept inbound turns under a row lock. Assign a sequence, invalidate reminder work, apply local STOP detection immediately, and enqueue remaining interpretation in order. Check the current input version after inference. If a newer turn invalidates a draft, discard it and reconsider the unprocessed turns together. Do not allow a delayed “yes” to approve a different proposal.

## Dispatch and interruption

```mermaid
sequenceDiagram
    participant C as Customer
    participant A as API
    participant D as PostgreSQL
    participant W as Worker
    participant T as TMS
    C->>A: Confirm current proposal
    A->>D: Store inbound turn and work in one commit
    W->>D: Claim work and read versioned facts
    W->>W: Interpret and validate
    W->>D: Commit authorized outcome, operation, audit and outbox
    W->>D: Claim dispatch and recheck latest policy and ownership
    alt Suppressed or authorization invalid
        W->>D: Cancel unsent action and record reason
    else Eligible
        W->>T: Send one immutable logical request
        T-->>W: Verified business result
        W->>D: Save effect and eligible receipt atomically
        A-->>C: Authorized change event after commit
    end
```

- Claim due outbox rows with `FOR UPDATE SKIP LOCKED`, increment generation and commit a lease. Proposed default is 45 seconds, renewed every 15 seconds for long tasks. A job remains durable until the business change and its completion marker commit together. Use distinct work identities per job type, subject and authorized revision. Requeue the same job for transient failure with bounded backoff. Dead jobs require an audited disposition.
- Use a consistent lock order for the affected contact, shipment, conversation, operation and work item. A transaction-scoped advisory lock on the scoped contact digest also covers the absence of a block row. Revalidate lease generation, expected version, current authorization and whether a prior effect is pending. Keep all remote calls outside DB locks. Reserve rate capacity before marking dispatch. Persist a dispatch marker and attempt record before network I/O. This commit defines the boundary beyond which cancellation cannot be guaranteed.
- Derive logical effect identity from the NDR, action and approved proposal revision. A duplicate command finds the same operation. Freeze the payload and idempotency key. A lost worker lease cannot fence a request already handed to the network. Reclaim dispatching work through [read-only reconciliation](../integrations/TMS_INTEGRATION.md) before considering a replay. Do not discard evidence from a late response, but do require the current owner to verify it.
- A takeover requires an unassigned conversation at the expected version. A competing operator must refresh after a conflict. The winning transaction records the operator, enters HUMAN_REVIEW, increments version and cancels unsent autonomous work. Keep the operator assigned through manual actions. Manual proposals require the same policy, customer confirmation and operation ledger. Resume only by an authorized release with fresh state and no outstanding ambiguity. Recompute the next step from all new messages.
- STOP commits a local contact block, invalidates unsent contact and operational work, and moves any open case to OPTED_OUT. Keep completed states terminal. Queue opt-out synchronization independently. A dispatched request may still complete. Record the result without restarting automation or sending a follow-up. Never equate a local block with a successful TMS sync.
- Schedule one reminder allowance per conversation and a distinct expiry job. Check prompt version, consent, timing, ownership and later inbound sequences at execution. Record the reminder and consume the allowance atomically. See [allowed transitions](../ai/CONVERSATION_FLOWS.md).

## Evaluation and streaming

Evaluation is flag-gated and isolated. Use the request key for the initial lookup, then atomically bind a short-lived encrypted credential reference to the evaluation session with its conversation. Use only that credential for each later lookup, write and reconciliation. Reject ownership mismatches and expired sessions. Perform the real NDR lookup before creating a conversation. Use the same durable commands and operation ledger with priority scheduling. Wait for the current turn's final result, including required TMS processing, before returning the [evaluation envelope](API_CONTRACTS.md). If unresolved at 25 seconds, return a non-2xx error. A disconnected client does not erase pending reconciliation. Never return an optimistic confirmation.

For live views, increment the tenant stream sequence under a short row lock at transaction end. Persist timeline entries before publishing SSE invalidations. A reconnect replays authorized changes after Last-Event-ID. An expired or invalid cursor requires a fresh snapshot. Restrict each event to opaque resource references and version hints. Client queries recheck permissions. Revoke streams when access expires. Use periodic refetch when streaming is unavailable. The tenant sequence serializes short commits per tenant, so monitor contention before expanding the pilot.

## Operational checks

Readiness checks dependency access and schema compatibility. Report worker heartbeat, oldest ready job age, dead jobs, uncertain operations, suppression sync failures and polling lag separately. Probe the process itself for liveness. Trace request, tenant alias, opaque operation ID, job generation, policy version, classified result and duration. Never record raw paths containing identifiers, model input, authorization headers or payloads. Exclude evaluation runs from live metrics.

Acceptance requires a duplicate webhook and overlapping poll to produce one greeting, stale agents to lose to takeover, stopped conversations to remain silent through restart, and an expired lease after a remote commit to reconcile without duplicate effects. Exercise the [fault matrix](../testing/TEST_STRATEGY.md) against the [database invariants](DATABASE_SCHEMA.md).
