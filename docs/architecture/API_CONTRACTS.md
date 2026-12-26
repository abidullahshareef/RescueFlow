# HTTP contracts

The evaluation success exchanges below come from the brief. Everything else in this document is a proposal for our application. [External TMS schemas](../integrations/TMS_INTEGRATION.md) await verification. Use HTTPS JSON UTF-8, opaque string IDs, UTC RFC 3339 instants, date-only ISO dates with IANA timezone for slots, and strings for PINs and AWBs.

## Mandatory isolated evaluation

Enable with ENABLE_EVAL=true only on the isolated evaluation deployment. Otherwise both routes return 404. Restrict ingress to the agreed evaluator without altering the request JSON. Omit additional client-required fields and credentials. Examples below use placeholders.

**POST /api/eval/conversations**

Request
```json
{"awb":"...","tms_api_key":"..."}
```
Success · HTTP 200
```json
{"conversation_id":"...","messages":[{"text":"..."}]}
```

Retrieve the relevant NDR from TMS with the supplied key before opening the conversation. If multiple failures cannot be distinguished, reject ambiguity. Bind the verified scope and encrypted credential reference to the conversation. Reuse an eligible existing opening for repeated admission to the same case. Never create a parallel effect ledger. Reject expired, incompatible or conflicting sessions. Return only the opening messages.

**POST /api/eval/conversations/{id}/messages**

Request
```json
{"text":"..."}
```
Success · HTTP 200
```json
{"messages":[{"text":"..."}]}
```

Return only new customer-facing replies in order after processing the turn and required write-back. Use only the bound supplied key for follow-ups and reconciliation. A safe no-contact result can have an empty array, subject to evaluator verification. Do not infer duplicate customer turns from identical text. Use versioned proposals to prevent duplicate effects. Never return 202 or a success while a required write remains uncertain. At 25 seconds return a sanitized 504 if incomplete, preserving durable work. A definitive provider failure returns a non-2xx when a required write fails. Confirm error expectations with evaluator. Disable gateway retries for POST.

## Proposed service API

Prefix /api/v1 except health probes. Use strict schemas and derive tenant and actor from authenticated context. List responses contain items, next_cursor (nullable), as_of and stream_seq. Default page 25, maximum 100. Bind opaque cursors to filters, scope and stable sort tuple with unique ID tie-break. Reject mismatches. Snapshot reads expose version. Require If-Match for state-dependent commands and Idempotency-Key for internal mutations. Store command ID, scope, request digest and result reference transactionally. Same key with different intent yields 409. Never use a web command ID as the TMS key. STOP admission and free text must remain available when the visible version is stale.

| Method and path | Input | Result or guard |
|---|---|---|
| GET /me | session cookie | actor, tenant mode, role and capabilities |
| POST /webhooks/tms | bounded authenticated envelope | 202 after durable intake, same result on valid replay. Disabled until verified |
| GET /shipments | reason, status, conversation_state, language, brand, from, to, priority, sort, cursor, limit | masked shipment, failure, waiting age, state, outcome, owner, priority and ID |
| POST /shipments/search | awb | scoped exact match via keyed lookup, no URL search leakage |
| GET /shipments/{id} and /shipments/{id}/timeline | internal ID, cursor for history | masked snapshot and ordered business evidence with trace references |
| GET /conversations and /conversations/{id} | list filters or ID | summary rows or scoped transcript page, owner, language, allowed actions and current proposal |
| POST /conversations/{id}/takeover or /resume | reason_code | 200 with new owner, state and version after commit. Reject competing owner or unsafe resume |
| POST /conversations/{id}/messages | text and client_message_id | 201 after storing an authorized operator message. Check assignment and suppression |
| POST /conversations/{id}/proposals | kind, fields, source_message_id | reviewed proposal or validation errors. No bypass of customer confirmation |
| GET /agents and /operations/{id} | status, cursor or operation ID | health, redacted runs, retries, evidence and attempts |
| GET /metrics | brand, from, to, zone, group_by, cutoff | counts, denominators, eligibility, units, provenance, missing evidence and freshness |
| GET /brands and PUT /brands/{id}/policy | tone, languages, actions, reminder policy, allowed rule codes | versioned validated policy. Reject arbitrary executable rules and conflicting edits |
| GET /audit | actor, action, trace_id, from, to, cursor | sanitized immutable journal |
| GET /events | session and Last-Event-ID | SSE resource ID, kind and version, sequence as event ID. Reauthorize on replay |
| GET /health/live and /health/ready | infrastructure only | process health and dependency/schema status without secrets |

### Customer scope

Exchange a short-lived single-use invitation via POST /customer/session for a conversation-bound cookie. Require an approved identity step before sensitive details. GET /customer/thread provides masked summary, language choices, permitted proposals and paginated messages. POST /customer/messages accepts client_message_id and either text or a typed choice with opaque proposal ID and revision. Return 201 with stored turn ID and sequence. A receipt follows through a separate refresh. POST /customer/stop accepts a command ID, atomically blocks contact and returns local status. GET /customer/events is scoped to that thread. No customer route accepts a user-chosen tenant, shipment, price or arbitrary tool name.

### Failures and contract governance

Return an error object with code, safe localized message, trace_id and retryable. Validation 422, missing identity 401, denied role 403, hidden resource 404, stale state 409 or stale If-Match 412, expired invitation 410, rate limit 429 with Retry-After, dependency rejection 502, unavailable 503, deadline 504. Never echo input, key, provider body or validator internals. On lost mutation response reload before resubmission with the same command identity.

Publish OpenAPI from reviewed Pydantic models, generate TypeScript in packages/contracts and block breaking diffs in CI. Test exact evaluation fixtures separately. Retain command receipts over the permitted retry window with a tenant, actor, route and key uniqueness constraint. See [schema](DATABASE_SCHEMA.md).
