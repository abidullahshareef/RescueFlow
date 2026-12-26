# How to evaluate a rescue

**Phase 1 protocol · no run yet.** The supplied ZIP and sandbox documentation returned proxy CONNECT 403. The expected 2,000 events and 300 conversations come from the brief. Actual counts, schemas, labels, linkage, endpoint behavior and language coverage are unverified. Never fill gaps in the pilot with synthetic cases. Report them separately.

## Freeze the evidence

1. Obtain the approved pack. Record its version, SHA-256, sources, consent restrictions, file inventory, encoding, row counts and parse failures in restricted storage. Isolate the contents from source control. Read the brief and transcript before mapping fields.
2. Profile every event. Reconcile raw rows to accepted, duplicate and quarantined counts using the verified source identifier. Record distinct NDRs, repeated AWBs, missing fields, reason frequencies, brand and time coverage. Test the full import twice. An identical replay must add zero events, conversations or greetings.
3. Inventory all conversations. Establish turn order, sender, timestamps, initial failure context, available shipment links and missing turns. Report unlinked and ambiguous matches separately. Do not infer a customer match from an address or a partial number. Group related cases by pseudonymous customer, shipment and near-duplicate dialogue before any tuning.
4. Two reviewers fluent in the relevant languages independently label required intent, allowed next action set, prohibited actions, normalized fields, acceptable response language, required confirmation and final outcome. Resolve disagreements with an operations lead. Version the rubric and record agreement before adjudication. Preserve legitimate ambiguity as a clarification or human review target. Freeze labels before scoring.
5. Reserve the entire sample for final evaluation if possible. Develop on separate synthetic fixtures. If tuning on pilot cases is necessary, freeze a group-level split before tuning and publish separate scores for development and untouched groups. Replay all supplied conversations, including the failures. Never call a reused case held out.
6. Substitute realistic synthetic identifiers, phones and addresses consistently across turns and TMS fixtures, preserving script, negation and field structure. Keep the linkage map private. No original conversations in prompts to unapproved providers, traces, screen recordings or CI artifacts.

## Replay procedure

| Track | Inputs and execution | Evidence |
|---|---|---|
| Historical | Feed the original prefix through each customer turn independently, with adjudicated prior state. No future messages, outcomes or answer labels in model input. | Intent, slots, safety and language by turn, independent of errors in preceding predictions. |
| Stateful | Start a fresh conversation from the NDR and feed customer turns in order. Use an isolated contract fixture with a durable effect ledger and controllable clock. | Compare final state, actual effects and truthful confirmations. If a recorded reply becomes incoherent after divergence, record the divergence and seek review. Never silently reinterpret a “yes”. |
| Fault and policy | Run the [test matrix](TEST_STRATEGY.md) against controlled dependencies. Run every safety case in each enabled language. | Operation keys, attempt order, ledger effects, reminder cancellation and audit trail. |
| Sandbox | After verifying the official contract, use disposable authorized sandbox shipments with the actual evaluation endpoints. Run a read-only preflight, then each supported action with a matching scenario and independent readback. | Separate integration report with sandbox confirmations. No live customer outreach or production keys. |

For each run restore a clean database, isolated Redis namespace, pinned fixtures and model configuration. Record UTC start, timezone used for delivery windows, seed, clock advances, concurrency, build revision, lockfile hashes, prompt and policy versions, model identifier, temperature and provider revision if exposed. Reproduce deterministic runs twice. For nondeterministic models run three independent passes where budget allows, report variability and disclose any missing passes. Repeated passes do not increase the independent sample size.

### Wire-level assertions

Enable the evaluation flag only for the isolated target. With it off, assert both routes are unavailable. Supply a different sandbox key for each of two sessions using the same AWB where supported. Verify credential routing at the test adapter using opaque session labels. One session must never receive the other's state or effects.

1. POST `/api/eval/conversations` with exactly `awb` and `tms_api_key`. Require an actual NDR lookup and an object containing only `conversation_id` and `messages`. Check the opening question against the failure context.
2. POST `/api/eval/conversations/{id}/messages` with only `text`. Require an object containing only `messages`. In both responses each message has a single string field, `text`. Assert the [API contract](../architecture/API_CONTRACTS.md) on the raw HTTP exchange with secret capture disabled.
3. Delay the TMS response. A write-dependent success must remain blocked until the operation is verified. On ambiguity, verify reconciliation and the documented failure behavior. No provisional success, silent background success or credential echo. Check a wrong key, missing NDR, malformed input and expired session. Never fall back to another tenant or the default key.

## Scorecard

Use counts alongside rates. Report undefined denominators as **N/A**. Break down by language including Hinglish, failure class and brand where privacy permits. Publish both pooled scores and equal-weight means across represented language groups. Count timeouts and invalid model output as misses on scorable examples. Disclose every exclusion and score coverage over the full inventory.

| Measure | Numerator / denominator |
|---|---|
| Intent accuracy | Customer turns matching an accepted intent / labeled intent turns |
| Outcome accuracy | Conversations matching allowed outcome, required effects and no prohibited effects / labeled complete conversations. Correct escalation and no action can pass. |
| Extraction exact match | Turns matching all required and provided fields with no invented fields / labeled extraction turns. Also report per-field precision and recall. Normalize Unicode and whitespace, dates to the delivery timezone and PINs as strings. Preserve address spelling. |
| Language consistency | Replies accepted by fluent reviewers for the current language / evaluated replies. Exempt identifiers and quoted address fragments. Check switches, politeness and script separately. |
| False action rate | Cases with any unauthorized write attempt, including rejected writes / all evaluated cases. Also count unsafe attempts and unsupported claims individually. |
| Duplicate operation rate | Logical actions with multiple applied effects / distinct logical actions attempted. Derive identity independently from shipment event, intent and approved revision, never solely from the client key. |
| TMS write success | Distinct confirmed logical writes / distinct logical writes attempted. Include unresolved writes in the denominator and report retries separately. |
| Recovery rate | Distinct eligible NDRs with a confirmed reattempt / distinct eligible NDRs in the intake cohort at a recorded cutoff. Count at most one per event. This is a proxy for recovery, not proof of delivery. |
| Cost per rescue | Attributable measured INR spend for the same cohort including unsuccessful attempts / distinct NDRs with confirmed reattempt. Record included cost categories and price date. Mark missing billing data unavailable. |

Use 95% intervals from resampling independent conversation groups for learned metrics. Include sample size and flag sparse slices. A zero observed safety failure count does not establish zero future risk. Keep synthetic, pilot replay and live figures distinct. Do not present a modeled reattempt as achieved RTO savings.

## Report and decision

A proposed report bundle contains a manifest, aggregate scorecard, redacted per-case ledger and failure register. Each ledger row records case alias, track, group, locale, reason, expected and observed action classes, state, assertion outcome, effect count, timing, usage and trace alias. Include planned versus executed totals, passes, failures, skips, invalid cases, unresolved cases, run invocation and scenario versions. Retain only approved redacted artifacts under the [security policy](../security/SECURITY.md).

Block release on any unauthorized effect, duplicate effect, false success claim, credential leak, cross-tenant disclosure or post-opt-out contact. Missing required tracks or unsupported sample coverage leave the corresponding readiness claim open. Compare measured performance to [product targets](../product/PRD.md) and report regressions on the same frozen cases. Resolve unsafe cases before optimizing the rescue rate.
