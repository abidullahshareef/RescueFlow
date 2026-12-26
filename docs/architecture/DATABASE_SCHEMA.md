# PostgreSQL logical schema

This is a proposed migration contract. Provider identifiers, event uniqueness and valid external statuses must be checked against the pilot pack and [TMS contract](../integrations/TMS_INTEGRATION.md) before implementation.

## Shared invariants

- Every table has an opaque UUID primary key `id` and UTC `created_at timestamptz`. Mutable rows also have `updated_at`. Except for `tenants`, each row carries a required `tenant_id → tenants.id` and a unique pair `(tenant_id, id)`. Every reference below is a composite FK including the tenant. Prefix every listed uniqueness constraint and ordinary index with `tenant_id`, except where marked global.
- Use mandatory PostgreSQL row-level security for tenant-bearing tables. Set tenant context locally per transaction from verified identity. Use separate migration and runtime roles. A dispatcher iterates explicitly authorized tenant scopes. Missing context denies access.
- Store identifiers and pincodes as text to preserve leading zeros. Use UTC instants for events, a date plus named zone for delivery dates, integer paise for money, integer versions and checked status values. Encrypted fields use authenticated envelope encryption and key versioning. Search sensitive values via purpose-specific keyed digests. Never use plaintext secrets in indexed metadata.
- In the tables below, a parent name in parentheses identifies the FK target. Fields are required unless marked optional or conditional. Keep frequently queried relations in columns. Versioned, validated JSON is reserved for provider-specific data, policy rules or variable outcome fields.

```mermaid
erDiagram
    tenants ||--o{ brands : owns
    tenants ||--o{ users : authorizes
    brands ||--|{ brand_policies : versions
    brands ||--o{ shipments : fulfills
    shipments ||--o{ ndr_events : encounters
    webhook_events o|--o{ ndr_events : supplies
    ndr_events ||--o| conversations : opens
    conversations ||--o{ messages : contains
    conversations ||--|{ conversation_states : records
    conversations ||--o{ agent_runs : processes
    conversations ||--o{ extracted_outcomes : proposes
    conversations ||--o{ human_interventions : delegates
    conversations ||--o| reminder_jobs : schedules
    conversations ||--o| eval_sessions : binds
    extracted_outcomes ||--o{ tms_operations : authorizes
    tms_operations ||--o{ tms_attempts : logs
    shipments ||--o{ shipment_timeline_events : records
    tenants ||--o{ audit_logs : retains
    tenants ||--o{ outbox_events : queues
    tenants ||--o{ contact_blocks : enforces
    tenants ||--o{ poll_checkpoints : tracks
```

## Identity, ingestion and consent

| Table | Main columns | Constraints and access paths |
| --- | --- | --- |
| tenants | slug, mode, status, stream_seq | Global unique slug. Mode live, sandbox or eval. Status active or suspended |
| users | issuer, subject, role, active | Unique issuer + subject. Index role + active. Service identities are separate from interactive users |
| brands | external_id, name, time_zone | Unique external_id |
| brand_policies | brand_id (brands), revision, rules, effective_at, author_id (users, optional for bootstrap) | Unique brand_id + revision. Index brand_id + effective_at. Immutable versions |
| shipments | brand_id (brands), awb_digest, encrypted AWB and customer snapshot, contact_digest, provider_status, source_time, version | Unique awb_digest within provider tenant, index brand_id + source_time and contact_digest. Confirm AWB scope before migration |
| webhook_events | source, delivery_identity, payload_digest, encrypted payload, status, received_at | Unique source + delivery_identity. Index status + received_at. Status received, applied or quarantined |
| poll_checkpoints | source, encrypted continuation if present, watermark if supported, version | Unique source. Update atomically with persisted page |
| ndr_events | shipment_id (shipments), optional webhook_id (webhook_events), event_identity, reason_raw, reason_class, occurred_at, received_at | Unique shipment_id + event_identity across transports. Index reason_class + occurred_at + id and shipment_id + occurred_at |
| contact_blocks | contact_digest, channel, blocked_at, source_ref, optional revoked_at | Unique active contact_digest + channel. Keep only a keyed digest for the block. Restrict revocation to independently verified re-consent |
| eval_sessions | conversation_id (conversations), credential_fingerprint, encrypted key reference, expires_at, optional revoked_at | Unique conversation_id. Index expires_at. Eval scope only, separate from live traffic |

Use the same stable, verified credential scope for repeated evaluation requests with the same key. Never create a new tenant merely to bypass a duplicate operation guard. Cross-key access to the same sandbox account needs a verified provider identity or isolation before parallel write testing.

## Conversation ledger

| Table | Main columns | Constraints and access paths |
| --- | --- | --- |
| conversations | ndr_id (ndr_events), state, language, version, optional assigned_user_id (users), last_activity_at, optional closed_at | Unique ndr_id. Index state + last_activity_at + id and language + last_activity_at |
| messages | conversation_id (conversations), seq, sender, optional user_id (users), source, source_message_id, encrypted body, status, optional receipt_at | Unique conversation_id + seq and conversation_id + source + source_message_id. Sender customer, agent or operator. Status stored, submitted, delivered, failed or suppressed. Delivery needs evidence |
| conversation_states | conversation_id (conversations), version, previous_state (nullable on creation), next_state, reason_code, actor_ref, trace_id | Immutable, unique conversation_id + version. Transition history may skip versions used solely for other edits |
| agent_runs | conversation_id (conversations), optional trigger_message_id (messages), input_version, policy_id (brand_policies), model_version, prompt_version, language, decision_code, duration_ms, optional cost_paise, trace_id | Index conversation_id + created_at and trace_id. Store decisions and safe reason codes only |
| extracted_outcomes | conversation_id (conversations), optional run_id (agent_runs), optional confirmation_id (messages), kind, schema_version, proposal revision, evidence references, encrypted fields, status, policy_id (brand_policies) | Index conversation_id + created_at. Status proposed, authorized, rejected or superseded. Freeze authorized payloads |
| human_interventions | conversation_id (conversations), user_id (users), action, reason_code, version | Unique conversation_id + version. Index user_id + created_at. Record takeover, manual action and resume |
| reminder_jobs | conversation_id (conversations), expected_version, due_at, status, optional sent_at | Unique conversation_id, partial index due_at for scheduled rows. Status scheduled, sent or cancelled |

Use the [transition table](../ai/CONVERSATION_FLOWS.md) and [agent specification](../ai/AGENT_SPEC.md) for the closed sets of states, transitions and outcomes. Enforce these in checks and the single conversation command handler. Lock the shipment before creating or resuming any active conversation. When two failures for the same shipment overlap, retain both events and hold the later one for review until the active one is resolved.

## Effects, work and observability

| Table | Main columns | Constraints and access paths |
| --- | --- | --- |
| tms_operations | outcome_id (extracted_outcomes), shipment_id (shipments), logical_effect_id, kind, idempotency_key, request_digest, encrypted request, credential_scope, status, optional confirmed_at | Unique shipment_id + logical_effect_id, outcome_id + kind, and globally unique idempotency_key. Index status + updated_at |
| tms_attempts | operation_id (tms_operations), attempt_no, phase, started_at, optional finished_at, result_code, optional provider_ref, trace_id | Unique operation_id + attempt_no. Phase dispatch or reconcile. Index trace_id. Persist start before network I/O |
| outbox_events | kind, work_identity, subject_ref, due_at, status, attempts, lease_generation, optional lease_owner and lease_until | Unique kind + work_identity. Partial indexes due_at + id for ready and lease_until for leased. Status ready, leased, done, cancelled or dead |
| shipment_timeline_events | shipment_id (shipments), stream_seq, occurred_at, kind, subject_ref, safe_summary, trace_id | Unique stream_seq. Index shipment_id + occurred_at + stream_seq. Append corrections as new rows |
| audit_logs | actor_type, opaque actor_ref, action, target_ref, decision_code, trace_id | Append only. Index target_ref + created_at, actor_ref + created_at and trace_id |

Subject, actor and target references are typed, opaque historical identifiers. Validate ownership in the transaction that creates them. They must survive deletion of personal data. Outbox consumers must reload the tenant-scoped target before dispatch. A missing target is a blocked job, never permission to reconstruct a write.

Operation statuses are **queued, dispatching, uncertain, confirmed, failed, cancelled**. Enforce one dispatching or uncertain operation per shipment via a partial unique index. A local contact block applies immediately regardless of any remote operation. Claim queued work using row locks and a lease generation. Only a matching generation can commit results. A stale dispatch marker requires reconciliation. Duplicate input reuses the stored result or work identity. See [backend coordination](BACKEND_SPEC.md).

## Lifecycle and migration gates

Proposed maximum retention, pending client and legal review, starts at collection. Delete eval key material within 24 hours or earlier on revocation. Erase raw provider bodies, personal fields, turn text and encrypted request payloads within 30 days. Keep minimized conversation and operational metadata for up to 90 days and sanitized audit entries for up to 365 days. Maintain suppression digests until verified withdrawal or mandated deletion. Before expiring deduplication records, prove the source replay horizon has passed or block older events from automated handling. Expired authorization never permits replay.

Purge child data in FK order, redact nullable payloads or destroy their envelope keys, and apply the same deletion schedule to exported copies and restored backups. Run Alembic migrations on an empty DB and a seeded previous version, check every cross-tenant FK violation, duplicate insert, partial unique constraint and query plan, and verify that deletion leaves no recoverable raw data.

## Session and command support

Apply the shared tenant, FK and temporal rules above. Add command_receipts with actor_ref, route, command_digest, request_digest, result_ref and expires_at. Unique actor_ref + route + command_digest, index expires_at. Reject stale commands outside the proposed 24-hour replay window using a server-issued form/session epoch. This does not expire the logical operation guard. Add customer_sessions with conversation_id, invitation_digest, optional used_at, optional session_digest, verified_scope, expires_at and optional revoked_at. Unique invitation_digest and unique non-null session_digest. Consume an invitation under lock. Delete expired transient session data within 24 hours. Keep identity-provider sessions outside these customer tables.

For cost attribution add usage_entries with ndr_id, source, source_record_digest, category, optional amount_paise and price_date, unique source + source_record_digest. Index ndr_id + category. Reconcile billed entries with agent run estimates and count each expense once. Missing charges remain unknown. Keep minimized records within the operational retention window.
