# Architecture and failure handling

~~~mermaid
flowchart LR
  Desk[Desk / session cookie] --> HTTP[Express]
  Chat[Customer UUID] --> HTTP
  Eval[Evaluator] --> HTTP
  HTTP --> Lock[Per conversation queue]
  Worker[Reminder and recovery timer] --> Lock
  Lock --> Policy[Local classifier and policy]
  Policy -. categories only .-> Model[Optional Gemini]
  Policy --> DB[(SQLite WAL)]
  Lock --> Client[Rate limited TMS client]
  Poll[Open NDR poller] --> Client
  Poll --> DB
  Client --> Sandbox[Dellivery sandbox]
  Client --> DB
~~~

## Storage and isolation

Startup runs idempotent schema creation in server.mjs and tms.mjs. The cases table has a random UUID, SHA-256 tenant and AWB lookup keys with a composite uniqueness constraint, and AES-256-GCM encrypted JSON with a fresh nonce per save. The JSON holds the NDR identifier, sandbox key, minimal shipment context, chat, language, proposal, timer flags, job, timestamps and verified events. The limits table persists each tenant's next permitted call. No raw feed phone, item list or original street address is retained. New addresses and customer replies remain visible in authorized chat. No transcript logging. Use encrypted volumes, protect backups and retire the pilot database and keys after the agreed retention period.

One process serializes turns and worker actions per UUID. SQLite uniqueness prevents duplicate imports. Start one instance only. For multiple replicas, move the queue and rate budget into transactional shared storage, add tenant-scoped database permissions and rotate credentials via a secret manager. Store messages separately and paginate the desk before operating at larger scale. The current browser polls the entire tenant.

## Write lifecycle

1. A reason-specific prompt starts the case. Local policy validates the date window in IST or checks a six-digit PIN with the sandbox. An explicit correction clears the earlier proposal. The model can only suggest intent.
2. A positive reply persists an action and random idempotency key before the first write. STOP persists suppression and the opt-out job together, including during human takeover.
3. Check current shipment state. If the target already matches, reconcile directly. Otherwise POST with the same durable key across attempts, then GET again. Compare the slot and date, address fields, payment-link event, opt-out flag or RTO status. Save event names and times without free-form TMS details.
4. A failed verification returns an error, never a simulated success. The worker rechecks pending jobs after restart. A definitive rejected operation goes to the desk when read-back confirms no change. Check the upstream status before resuming. A STOP supersedes any outstanding proposal. Already committed courier actions cannot be undone by STOP.
5. The client spaces requests by at least 2.05 seconds per key and honors numeric Retry-After with bounded exponential retries on transient errors. The feed follows next_page and pauses between pages. Polls recur five minutes after completion. Open-feed changes during pagination are picked up on later scans. The 30-minute outreach goal needs operational monitoring.

## Trade-offs

Local inference minimizes exposure and cost. Short messages, code-switching, unusual addresses and ambiguous negation remain difficult. The UI uses textContent and a restrictive content policy. Operator keyword filtering is a guardrail, not comprehensive moderation. Customer links are bearer capabilities without expiration. Require stronger identity, expiry, opt-out synchronization across unrelated shipments, monitoring, retention automation and load testing before any real deployment involving customer data.

## Release 2 additions

Local policy handles opt-out, confirmation, abuse and protected commercial terms before provider inference. For eligible sandbox turns, pre-defined categorical indicators go to Gemini when both server settings are present. Only a single permitted intent supported by the input flags is accepted. No response text from the provider is shown to the customer. Invalid, incomplete or unsupported output produces a visible fallback status. Session counters are in memory. Conversation events are persistent.

A separate history array preserves desk transitions, proposals, confirmations and inference events when the latest TMS timeline is refreshed. The browser merges history, customer chat and TMS timestamps. A request to change a verified outcome opens a review on the original case. A duplicate affirmative turn receives no new response. Distinct turns with identical wording cannot always be disambiguated without channel message IDs.

Production requires an explicit database path and TMS key. Store the same encryption secret across restarts. Schema creation is idempotent and release 2 reads records without a history field. New brand policy settings apply to new records. The startup check cannot establish how long the host will retain a volume.

## 4821 update

Separate the proposal version and source message ID, confirmed job with immutable payload and idempotency key, action evidence and final delivery status. One encrypted case document holds the first three. No authoritative delivered outcome feed exists in the supplied API. All final delivery rates remain unavailable. New records index a tenant hash and NDR identifier hash. Start with a new database. Do not reuse the v2 AWB-indexed database.

SQLite control stores poll progress, pilot threshold and suppression. Leases coordinate conversation handlers on one local disk with expiry and heartbeat. Keep a single production instance. The limits table uses conditional acquisition with a 2.05 second minimum gap. Feed pages yield to customer traffic. A dedicated synthetic courier table commits before the lost-response fault. Only the simulated adapter uses it. The worker shares the HTTP process and reports a heartbeat at /health. Denials or mismatches open a desk review. Never manually retry with another key. The same-case opt-out wins over desk takeover.

Remaining gaps include database migration of old episodes, multi-host coordination, independently verified final status, full cohort matching, production access controls and formal incident automation. The app polls full desk snapshots with revision-aware rendering. It does not offer an incremental event stream. The model uses the REST endpoint and allowlisted feature labels. Only its constrained intent can influence routing. Language and slot/address validation remain local.

## Desk sessions in v4

GET /session reports authentication and workspace mode. POST /session validates the single desk credential, limits bad attempts per peer IP, and issues a random cookie. It is HttpOnly, SameSite Strict, Secure in production and valid for 12 hours. The desk_sessions table stores a digest bound to tenant, password and data secret plus absolute expiry. POST /session/logout deletes that row. Operations endpoints return JSON 401 without a browser challenge. Login and mutations require JSON and reject cross-origin browser requests. The form confirms that the browser retained the cookie before loading the desk. Polling stops on 401. The customer and evaluator routes have no dependency on operator sign-in.

One shared desk account suits a private pilot only. For a public pilot use synthetic data and dedicated test access. Protect the proxy, preserve the original Host, configure edge throttling and keep evaluation disabled outside the agreed window. A proxy can make multiple users share a login rate limit. Introduce per-user identities and an access audit before real customer use.

The classifier uses an abort timeout of 12.5 seconds per request and one retry with jitter for HTTP 503. This retry covers classification alone and never submits another courier write. A failure still reports local fallback.
