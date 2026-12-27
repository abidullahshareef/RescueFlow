# How RescueFlow handles a failed delivery

[Quick start](README.md#run-the-pilot) · [HTTP and storage reference](docs/REFERENCE.md) · [Operations](docs/DEPLOYMENT.md) · [Design history](docs/architecture/PHASE_1_DECISIONS.md)

**Phase 2 pilot.** The API records a customer's decision and queues any authorized action in the same database transaction. A worker checks the result independently. This separation lets the conversation survive a lost response without claiming a delivery has been rescheduled twice.

## System map

```mermaid
flowchart TB
    staff["Operations desk"] --> web
    customer["Customer chat"] --> web
    web["Next.js · port 3000"] -->|"Same-origin /api requests"| api["FastAPI · port 8100"]
    api -->|"A case changes"| rules["Conversation and policy engine"]
    rules -.->|"Optional cue classification"| model["Approved model endpoint"]
    rules -->|"Decision"| api
    api -->|"Case, messages, audit and operation"| db[("SQL database")]
    api -.->|"Shared rate counters"| redis[("Redis")]
    worker["Dispatcher"] -->|"Claim, verify and record"| db
    worker -->|"Demo only"| sim["Simulated carrier"]
    sim -->|"Separate commit"| db
    api -->|"Staff event stream"| web
```

The pilot has **no active connection to a carrier**. Its [transport primitives](apps/api/rescue/transport.py) and [evaluation endpoints](apps/api/rescue/integration.py) are isolated until the provider contract is verified. Private mode cannot issue a simulated success.

| Concern | Local demo | Private Compose deployment |
| --- | --- | --- |
| Startup | [Demo script](scripts/demo.sh) runs Alembic before serving requests | [Compose](compose.yaml) starts PostgreSQL and Redis, migrates, then starts API, web and worker |
| Data | SQLite in WAL mode, seeded once per scope | PostgreSQL 17, one database per environment and tenant |
| Dispatch | Embedded worker in the API process | Separate process using the same API image and database |
| Rate limits | In-process counters | Redis 7.4 counters shared across API replicas |
| Access | Selectable demo roles and synthetic customer links | Password sessions, one-use invitations and a required HTTPS origin for browser writes |
| Confirmation | Durable synthetic ledger | Missing integration leads to a failed operation and review for an unsuppressed case |

### Sleeping services

The [free pilot](docs/DEPLOYMENT.md#1-free-hosting-for-a-personal-pilot) uses the same Next.js frontend on Vercel with one Render API and an external Neon database. The host runs migrations and provisions a first admin only for an empty tenant. The API wakes an in-process worker at startup and after successful application requests. An idle host can delay reminders and reconciliation. Queued operations, encrypted conversations and credentials persist in PostgreSQL. Liveness checks avoid querying storage. Readiness checks explicitly test it.

## Follow a reschedule

A customer who missed a delivery asks for tomorrow afternoon. The engine resolves relative dates in India Standard Time. A choice creates a time-limited proposal. The customer's explicit confirmation is a second turn.

```mermaid
sequenceDiagram
    autonumber
    actor C as Customer
    participant A as API
    participant E as Engine
    participant D as Database
    participant W as Worker
    C->>A: Send preferred date and slot
    A->>E: Evaluate current choices and policy
    E-->>A: Return proposal
    A->>D: Persist proposal and transcript
    A-->>C: Show date and time for review
    C->>A: Confirm with case version and message ID
    A->>E: Recheck consent, expiry and availability
    alt Proposal still valid
        A->>D: Commit turn, pending case, audit and operation
        A-->>C: Request pending
        W->>D: Claim operation and check current authority
        W->>D: Commit demo effect separately
        W->>D: Read back effect by operation ID
        alt Matching effect and eligible case
            W->>D: Record confirmation, outcome and receipt
        else Uncertain effect
            W->>D: Record uncertainty and request review
        end
    else Stale proposal or changed availability
        A->>D: Record review decision without dispatch
    end
    C->>A: Refresh conversation
    A-->>C: Return committed messages and status
```

This sequence shows the **demo** path. A concurrent edit can also cause a `409` before the engine runs. The client must refresh the case and let the customer review the latest proposal. A receipt for an address change or payment-mode change does not authorize a second action.

## Who makes each decision

| Responsibility | Owner | Boundary |
| --- | --- | --- |
| Normalize a failure | [Intake](apps/api/rescue/intake.py) | An admin submits a trusted internal event. A repeated source ID with a conflicting AWB or reason returns 409. A second source for an existing AWB needs manual reconciliation. |
| Interpret a message | [Engine](apps/api/rescue/engine.py) | Locale, current stage, explicit choices and deterministic rules guide the next question. Optional inference receives predefined cues and a language code. A timeout or invalid hint falls back to rules. |
| Accept a command | [Workflow](apps/api/rescue/workflow.py) | Enforce ownership, suppression, versions and message identity inside a write transaction. Preserve the original message ID on retries. |
| Execute and verify | [Worker](apps/api/rescue/worker.py) | Recheck policy and case authority before dispatch. A matching ledger record is required for confirmation. |
| Show evidence | [Read models](apps/api/rescue/views.py) | Staff can inspect the timeline and operations. A customer sees a masked AWB, transcript, current choices and any active proposal. |

## Case lifecycle

The case state controls who can speak. The operation status tracks the worker's progress. The two can differ, especially if the customer opts out during dispatch.

```mermaid
stateDiagram-v2
    [*] --> WAITING_FOR_CUSTOMER: Greeting
    [*] --> HUMAN_REVIEW: Policy requires review
    WAITING_FOR_CUSTOMER --> REMINDER_SENT: Eligible after one hour
    REMINDER_SENT --> WAITING_FOR_CUSTOMER: Another question
    WAITING_FOR_CUSTOMER --> HUMAN_REVIEW: Ambiguity or takeover
    REMINDER_SENT --> HUMAN_REVIEW: Escalation
    HUMAN_REVIEW --> WAITING_FOR_CUSTOMER: Owner resumes an eligible case
    WAITING_FOR_CUSTOMER --> ACTION_PENDING: Valid confirmation
    REMINDER_SENT --> ACTION_PENDING: Valid confirmation
    ACTION_PENDING --> RESOLVED: Confirmed receipt
    ACTION_PENDING --> HUMAN_REVIEW: Rejected or uncertain
    WAITING_FOR_CUSTOMER --> OPTED_OUT: STOP
    REMINDER_SENT --> OPTED_OUT: STOP
    HUMAN_REVIEW --> OPTED_OUT: STOP
    ACTION_PENDING --> OPTED_OUT: STOP
    RESOLVED --> OPTED_OUT: STOP
    OPTED_OUT --> [*]
```

- **Human review** can be unassigned or owned. Takeover pauses automation and cancels the reminder. Only the assigned operator may reply or resume. A pending or uncertain operation blocks resume.
- **STOP** takes precedence over ordinary version and state checks. It suppresses contact locally, cancels the reminder, clears ownership and queues synchronization. A late receipt cannot restart contact. Suppression currently applies to one case. Historical `CLOSED` cases also reject ordinary replies.
- **Reminder** eligibility is checked again at dispatch. At most one reminder is posted when the policy permits it and the conversation remains eligible.

## Storage and concurrency

```mermaid
erDiagram
    TENANTS ||--o{ USERS : scopes
    TENANTS ||--o{ BRANDS : configures
    TENANTS ||--o{ CASES : contains
    USERS ||--o{ SESSIONS : opens
    USERS o|--o{ CASES : owns
    CASES ||--o{ MESSAGES : orders
    CASES ||--o{ INVITATIONS : authorizes
    CASES ||--o| REMINDERS : schedules
    CASES ||--o{ OPERATIONS : requests
    CASES o|--o{ AUDIT : contextualizes
    OPERATIONS ||..o| DEMO_EFFECTS : correlates
```

The diagram omits repeated tenant links. The dotted relation is a lookup by operation ID. The demo ledger has its own commit and a unique operation ID. Brand policy is looked up by tenant and name. See the [generated table inventory](docs/REFERENCE.md#database) for physical columns, foreign keys and uniqueness constraints.

**One case represents one shipment failure and one conversation.** The case ID doubles as the conversation ID. SQLAlchemy scopes business queries to the configured tenant. PostgreSQL locks the tenant row for a write transaction. SQLite uses `BEGIN IMMEDIATE`. This simplifies concurrent claims but limits write throughput. Model inference runs outside that lock and a version change invalidates its hint.

| Failure | What prevents an incorrect result |
| --- | --- |
| Double-submitted turn | The key combines case, sender and client message ID. An identical retry returns the existing result. Changing the text under that ID returns 409. |
| Two operators claim a case | A stale version or an existing owner blocks the losing claim. |
| Brand policy changes after confirmation | The worker checks the saved policy revision before dispatch and cancels an unauthorized queued operation. |
| Worker stops after dispatch | A 45-second lease expires. The next worker reconciles the earlier dispatch. The original lease can no longer finalize that operation. |
| Effect cannot be verified | A missing or contradictory demo result becomes `UNCERTAIN`. The system does not issue a receipt or automatically resend it. |

## Live views and reporting

The [workspace](apps/web/components/Workspace.tsx) subscribes to `GET /api/v1/events`. The event ID carries the tenant audit sequence. A change triggers authenticated refetches instead of streaming customer content. The server rechecks the session during the stream and supports the last event ID on reconnection. The visible workspace also refreshes every 30 seconds. The [customer thread](apps/web/components/Chat.tsx) polls independently every four seconds.

**Rescue rate** equals the number of cases with a confirmed reattempt outcome divided by all cases created in the selected brand and time window. The chart groups by intake time. A zero denominator displays N/A. The pilot does not measure final delivery or cost savings.

## Production boundaries

The [security guide](SECURITY.md) covers credentials, private sessions and reporting. The [release checklist](docs/DEPLOYMENT.md#external-gates) covers the live carrier contract, identity and messaging providers, privacy review, repeat failures, monitoring and load testing. The [original design decisions](docs/architecture/PHASE_1_DECISIONS.md) remain available for comparison.
