# System architecture · proposed

One region, one application domain, two scalable Python processes. No application has been initialized. [Discovery](../discovery.md) records external dependencies.

```mermaid
flowchart LR
  C[Customer browser] --> G[HTTPS gateway]
  O[Operations browser] --> G
  G --> W[Next.js web]
  G --> A[FastAPI and SSE]
  A --> I[OIDC and scoped sessions]
  A --> P[(PostgreSQL)]
  A --> L[Shared TMS adapter]
  B[Durable worker] --> P
  B --> M[Local redaction and model port]
  B --> L
  L --> R[(Redis quotas)]
  L --> T[Approved TMS origin]
  T -. verified webhook if supported .-> G
  A --> S[Sanitized telemetry]
  B --> S
```

## Deployment and trust

Serve web and API behind one TLS origin, routing /api to FastAPI with SSE buffering off. Isolate evaluation on a separate deployment with its own credentials and data. Only the gateway is public. Restrict worker egress by destination, use private database networking and managed secrets. Serve authenticated pages without shared caching. Customer contact initiation means a stored conversation ready for an authorized session. An external invitation requires approved infrastructure.

Keep transaction logic shared between API and worker. The worker polls NDRs, drains durable outbox work, checks reminders and reconciles uncertain dispatches. The API authorizes admissions, reads local projections and waits for evaluation completion. Analytics reads indexed local records. Neither browser calls the transport management system directly.

## Failure decisions

| Decision | Reason and cost | Reconsider when |
|---|---|---|
| PostgreSQL worker with renewable leases | Commit work with business evidence. Polling adds latency and row churn. | Queue age misses target after measuring indexes, batching and worker capacity |
| Redis shared quota, no durable work | Coordinate across replicas. Block new TMS calls on unknown budget while local STOP stays available. | One verified provider quota service can enforce every call |
| SSE plus regular POST | One ordered notification stream per active workspace, simple reconnect and authorization. Needs long-lived connections. | Proxy buffering or sustained fan-out prevents the freshness target |
| Model proposes, policy decides | Handles varied language with deterministic writes. More reviews when confidence is low. | Evaluate better interpretation on held-out data without loosening permissions |
| Modular monolith | Keeps a five-day pilot deployable. Shared release cadence. | Independent ownership or scaling justifies service extraction |

## Recovery trace

```mermaid
sequenceDiagram
    participant U as Customer
    participant A as API
    participant D as PostgreSQL
    participant W as Worker
    participant T as TMS
    participant O as Operator
    U->>A: Confirm exact slot
    A->>D: Store turn and enqueue
    W->>D: Revalidate and persist operation plus dispatch job
    W->>T: Send with stable key
    T--xW: Response lost
    W->>D: Record uncertain result
    A-->>O: Invalidate timeline
    W->>T: Read shipment timeline
    alt Unique matching effect
        W->>D: Record confirmation and eligible receipt
        A-->>U: Refresh authorized thread
    else Insufficient evidence
        W->>D: Hold operation and flag for review
        A-->>O: Refresh case, block conflicting write
    end
```

## Operations

Scale by oldest due job and processing time while honoring per-credential limits. With one 30 rpm key, just 2,000 individual reads would take about 67 minutes at full quota. Prefer verified paginated ingestion and reserve capacity for urgent reads and writes. Report lag independently of application health. On DB outage reject new commands without an acknowledgement, stop dispatch and alert. On model failure allow only deterministic verified selections or review. On stream failure show age and refetch. On worker failure restart and reclaim leases.

Before production, rehearse backup restore into a fenced tenant, apply deletion records, recheck suppression and pending effects against the provider, then explicitly release dispatch. Set alert owners for lost heartbeat, dead jobs, pending opt-out sync, uncertain effects and stalled polling. Deploy additive migrations first, then compatible workers and API, then web. Roll back code with dispatch paused if versions disagree. Never replay an entire write queue to recover.

See [backend boundaries](BACKEND_SPEC.md), [schema](DATABASE_SCHEMA.md), [API](API_CONTRACTS.md) and [security](../security/SECURITY.md).
