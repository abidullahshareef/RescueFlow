# Product requirements · pilot proposal

**Goal.** Give a customer one safe path to correct a failed delivery, and let an operator see exactly what changed. The primary product metric is a verified reattempt per eligible event. Ultimate delivery and incremental RTO reduction require separate follow-up.

## People and decisions

| Person | Job and constraint | Useful result |
|---|---|---|
| Customer on a phone | Fix time or address quickly in a comfortable language, possibly on a shared device | One question at a time, minimal disclosure, exact summary and truthful receipt or help |
| Recovery specialist | Resolve an unclear answer without racing automation | Reason, last turns, ownership and pending writes in one view |
| Shift lead | Prioritize scarce time across brands | Oldest at-risk cases and unresolved writes with direct drill-down |
| Brand administrator | Limit what can be offered | Versioned actions, languages, tone, rules and reminder policy enforced at dispatch |
| Auditor / reliability engineer | Reconstruct an outcome after a timeout | Ordered decision, attempt and evidence trail without exposed credentials |
| Sponsor | Assess intervention cost and delivery impact | Matched cohorts with cutoffs and explicit unknowns |

## Functional acceptance

| ID | Priority and capability | Acceptance evidence |
|---|---|---|
| R1 | P0 · acquire NDRs | Poll resumes after a crash. An overlapping authenticated webhook creates no second case. Quarantine unknown identity. Worker opens eligible chat with dashboard closed. |
| R2 | P0 · customer response | English, Hindi, Hinglish and Tamil support free text and verified choices. Preserve corrections. Invalid PIN, obsolete slot or incomplete address produces a specific question without a write. |
| R3 | P0 · action integrity | Each supported address, reattempt, prepaid or return change requires current evidence, separate consent, policy authorization and readback or conclusive result. One logical effect survives lost responses. No refund or discount offers. |
| R4 | P0 · contact control | STOP takes effect locally before inference. No further outreach even on sync failure. At most one eligible reminder per case. Silence never authorizes return. |
| R5 | P0 · ops intervention | Find by AWB, filter and sort queue, inspect complete timeline, take ownership, reply and resume. In a simultaneous claim only one wins. Uncertain writes block competing actions. |
| R6 | P0 · evaluation | Both exact [routes](../architecture/API_CONTRACTS.md) work with supplied credentials and no staff clicks. Disable outside isolated evaluation. |
| R7 | P1 · supervision | A failed operation links from dashboard through monitor to sanitized attempts. Review and failed counts reconcile with filtered queue. Stale data visibly dated. |
| R8 | P1 · governance | Administrator changes policy. Stale clients get a conflict. A queued disallowed write is blocked. Record author and revision. Searchable audit is read-only. |
| R9 | P1 · analytics | Date and brand filters persist through drill-down. Break down by failure, language and brand. Show delivery evidence, returns, cost and eligibility coverage. Keep demo, evaluation and live tenants separate. |
| R10 | P1 · presentation | All nine [screens](../architecture/FRONTEND_SPEC.md) support Obsidian Dark, Precision Light, a saved theme choice, keyboard, touch, reduced motion, errors, empty data, loading and reconnection. Validate on mobile and desktop. |

P0 includes basic readable responsive styling and accessibility. P1 refines the experience and is required for the complete product review. P2 includes a separate marketing story. Both visual modes are required from the first component. Exclude carrier routing, actual payment collection, autonomous refunds, voice calls, WhatsApp network integration, model training on personal conversations and unverified redirect actions. Customer messaging in this pilot is a web session. Real invitation delivery requires a separately approved channel.

## Measurement contract

Filter by tenant, brand and NDR received time using a half-open interval in the selected reporting timezone. Freeze eligibility using published rules at intake. Include refusals, unanswered and human-reviewed eligible cases regardless of outcome. Report exclusions by reason. Keep unknown eligibility visible. Compare equal-age cohorts at an explicit cutoff. Count distinct NDRs unless specified. Always show numerator, denominator and freshness. Empty denominators and absent evidence yield N/A.

| Measure | Definition |
|---|---|
| Total / eligible | Unique accepted events / subset meeting verified pilot scope. Report duplicates and quarantines separately. |
| Contacted / resolved | Verified opening display or customer reply / cases reaching RESOLVED. Show as two counts. A stored greeting alone is insufficient. |
| Rescued / rescue rate | Eligible events with at least one verified reattempt / all eligible events. Include manual actions and split by actor. In the mockup all 1,248 are eligible. |
| Resolution time | Mean and p90 from event receipt to RESOLVED for resolved cases. Show unresolved count and age alongside. |
| Review / failed | Open HUMAN_REVIEW cases including claimed cases / distinct definitively failed operations. Count uncertain operations separately. |
| Delivery and RTO | Independently verified delivered or returned cases over matured eligible cases, with unknown status reported. Attribute once per shipment to its index event for financial analysis. |
| Cost and savings | [Measured INR cost per rescue](../testing/EVALUATION.md). Estimate signed avoided returns as comparable baseline RTO rate minus intervention RTO rate, times unique exposed shipments. Multiply by ₹150 and ₹200, sort bounds. Label as a modeled range. Suppress without comparable baseline, equal follow-up and verified returns. |

## Proposed release thresholds

Require zero observed unauthorized or duplicate effects, false confirmations, cross-tenant disclosures or contacts after suppression. Require every attempted effect traceable. Pilot review targets ≥90% adjudicated outcome accuracy and ≥95% language consistency with per-language reports and uncertainty. Set a commercial uplift target after baseline analysis. No observed scores yet.

For a proposed staging check with 20 concurrent operators and 50 active chats, target p95 queue reads ≤500 ms and durable inbound acknowledgement ≤1 s, independent of model and TMS latency. Track end-to-end completion separately. Limit real TMS calls to the verified quota. Test downstream delays with fixtures. Target mobile p75 LCP ≤2.5 s, INP ≤200 ms and CLS ≤0.1. WCAG 2.2 AA is the design target. Require restart recovery, restoration rehearsal and no lost acknowledged turns in fault tests.

## Risk register

| Risk / severity | Owner | Mitigation and trigger |
|---|---|---|
| Missing primary evidence · critical | Product | Block contract freeze and production claims until source inspection |
| Lost write or stale confirmation · critical | Backend | Reconcile, fence duplicate effects, escalate unknown result |
| Wrong recipient or leaked address · critical | Security | Private session, minimal disclosure, revoke on dispute, run isolation tests |
| Translation reverses consent · high | Agent | Test negation with fluent reviewers, confirm exact terms, defer ambiguity |
| Quota backlog misses cut-off · high | Operations | Measure oldest job, prioritize consent and reconciliation, escalate before deadline |
| Stale policy during takeover · high | Backend | Version and lock, revalidate before dispatch, display in-flight boundary |
| Persuasive but misleading UI · high | Design | Source labels, explicit pending copy, accessible review of every destructive choice |
| Biased savings estimate · high | Analytics | Deduplicate shipments, show unknowns, require comparable baseline |
