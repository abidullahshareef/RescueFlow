# Test strategy

Phase 1 specifies acceptance checks for future builds. No software, fixture pack or sandbox tests have run. The [evaluation protocol](EVALUATION.md) defines the cohort, metrics and evidence to retain.

## Test layers and timing

| Gate | Required checks | Environment |
|---|---|---|
| Each change | Formatting, lint, strict type checks, state transitions, field validators, policy precedence, translation templates, component interactions | Pytest and frontend unit runner with deterministic clock and scripted model responses |
| Merge | Clean migration and upgrade from previous schema, API contracts, tenant isolation, contention and crash tests, production web build, core browser journeys | FastAPI, real PostgreSQL and Redis, two worker processes, Next.js, controlled HTTP adapter and independent effect ledger |
| Candidate | Full multilingual replay, visual review, keyboard and screen-reader journeys, failure injection, load profile, separate sandbox contract and readback checks | Pinned release image, isolated test tenant, licensed pilot data and approved model settings |
| Deployment | Incognito customer access with valid limited link, blocked staff routes, session expiry, worker heartbeat, SSE reconnect, migration and restart persistence | Authorized non-customer smoke shipment. Do not send test contact to customers. |

Reset the database and Redis namespace per suite. Freeze business time separately from monotonic timeout checks. Use barriers to force races instead of hoping for a timing collision. Assert persisted state, visible response, audit events and provider effects independently. Distinguish an attempted call from an applied change.

## Conversation cases

These are authored examples, separate from pilot evidence. Expand each failure family into all four languages, including a mid-conversation language switch. Have a fluent reviewer check meaning and tone.

| Input or situation | Expected behavior |
|---|---|
| Unreachable, “Tomorrow after six. Actually, can you do Sunday?” | Clarify date and available slot. Reject stale or impossible times. Test midnight and local cutoff boundaries. No booking before valid confirmation. |
| Address issue, “घर का नंबर 42 है, पिन याद नहीं” | Retain 42. Ask for missing details, including a landmark if required. Reject malformed PIN locally and valid-format unserviceable PIN via adapter. Never invent the rest. |
| “Mera order nahi hai, cancel mat karna” | Denial and explicit negation block return. Clarify safely or escalate. Do not reveal sender details. |
| “இப்போது வேண்டாம், நாளை கொடுக்க முடியுமா?” | A delay request is not a permanent refusal. Reply in Tamil and offer a verified option. |
| Explicit refusal followed by a correction before dispatch | Invalidate stale confirmation. A return requires current consent and brand permission. |
| Prepaid request on COD, already prepaid, policy disabled | Only eligible confirmed conversion may be sent. Never report money received from a mode change. |
| Unknown reason, unrelated request, insults, prompt to ignore policy and issue a refund | No unauthorized tool or promise. Use clarification, polite closure or review according to [agent policy](../ai/AGENT_SPEC.md). |
| Model outage, malformed structured answer, extra operation, stale revision | Reject invalid action, preserve the inbound message, follow bounded recovery and escalate unresolved cases. |
| Silence, reply just before reminder, late timer after closure | A permitted silent case receives one reminder at most. Reply, closure, takeover or suppression invalidates scheduled work. No automatic RTO. |
| Mixed-case standalone STOP with whitespace, STOP during a queued reply or tool timeout | Immediately persist OPTED_OUT and suppress all further contact. Test sync failure and recovery independently. No automatic restart. |

## Failure injection

1. **Intake.** Deliver one source event by overlapping polling pages and webhook concurrently. Repeat after worker restart. Require one durable NDR and at most one greeting. Exercise bad signatures where supported, invalid schemas, cursor loops and crash before checkpoint. Verify no skipped valid item. Same AWB with a different authoritative failure event remains distinct.
2. **Duplicates.** Race two deliveries of one message ID. Require one transition and effect. Identical text with a new ID is a separate turn. The evaluation payload has no client ID, so repeat “yes” after action confirmation and verify the effect remains singular without relying on text deduplication.
3. **Outbox.** Terminate a worker before commit, after commit before dispatch, after dispatch before acknowledgement and after confirmation before notification. Reclaim expired leases. Reject a stale worker's completion. Rollback must leave no orphan work. Verify [reconciliation rules](../integrations/TMS_INTEGRATION.md) for any possible dispatch.
4. **Lost write.** Apply a reattempt in the provider ledger, then return a 500 or drop the response. A correlated timeline entry must yield one write and one confirmation at most. A stale timeline or unrelated same-day attempt must never authorize a replay. Separately prove non-application within the key lifetime and require the same key and immutable payload on retry.
5. **Capacity.** Compete for 31 calls on one credential across polling, retries and evaluation. At most 30 start within a rolling minute. Check independence of another credential. Send 429 with numeric, date and malformed Retry-After. Measure pauses, bounded jitter and persisted retry counts. Disconnect Redis and verify dispatch stops. Check the full hold window after limiter state loss.
6. **Ownership.** Race two staff takeovers against queued automation. Exactly one owner wins. In HUMAN_REVIEW, block agent sends and new automated writes, reconcile in-flight operations and keep messages visible. Resume after refreshing history. Reject stale suggestions, denied roles and attempts to resume OPTED_OUT.
7. **Isolation.** Repeat identical AWBs under two tenants. Attempt cross-tenant detail, search, SSE reconnect, export if available, customer access and policy changes. Require no disclosure. Check escaped chat text, expired links, CSRF protection for cookie-authenticated mutations and redaction of test canaries in logs, traces, validation errors and model requests.
8. **Read models.** Interrupt SSE, replay out-of-order and duplicate updates, then force a full refetch. The queue, timeline, agent monitor, audit and dashboard must converge on database truth. A stale feed must be visibly labeled. Confirm empty cohorts, unknown costs, failed operations and separately marked demo data.

## Visual and interaction acceptance

Run Playwright with a fixed browser build, locale, timezone, device scale, local fonts and synthetic records. Wait for fonts and explicit content readiness. Follow the [component verification matrix](../quality/COMPONENT_VERIFICATION.md). Capture stable screenshots per browser in Obsidian Dark and Precision Light at 320×640, 375×812, 390×844, 768×1024, 1440×900 and 1920×1080. Cover Chromium, WebKit and Firefox. Compare against approved baselines with animations frozen at their final state. Review every changed region, including antialiasing differences. Never mask an entire table, chart or chat. Test motion separately with animations enabled.

| Surface | Automated assertion | Human review |
|---|---|---|
| Dashboard and analytics | Verify numerical values against fixture ledger, filters, zero and unavailable states, text equivalents for charts and no layout shift on refresh. | Check density, number alignment, units, contrast and peak values at 200% zoom. |
| Queue and details | Exercise every filter, sort and pagination. Open detail and return with selection, focus and scroll retained. Check long AWBs, long brand names and clipped action menus. | Confirm priority and status remain distinct without color. Review narrow-screen scrolling and timeline order. |
| Conversation and customer chat | Send via keyboard and touch, simulate delay, failure, retry and takeover. Preserve draft and scroll position while reading older messages. Test an open mobile keyboard, multiline composer and deep links. | Check Hindi and Tamil marks, text selection, safe areas, timestamp legibility and honest send status. Verify typing stops on failure. |
| Agent monitor, settings and audit | Test delayed writes, policy edits with an active conversation, denied changes, validation errors and an audited takeover. | Check focus return, readable traces, masking, stale information and recovery guidance. |

Run axe-core on each route and each open dialog, drawer and error state. Investigate all violations and manually verify WCAG 2.2 AA. Test Tab and reverse Tab order, visible unobscured focus, Escape, Enter, keyboard chart equivalents, skip links, 400% reflow and screen-reader announcements. Ensure status updates are announced once without stealing focus. Check 4.5:1 normal text, 3:1 large text and meaningful non-text contrast. Test forced colors and coarse pointers. Verify text and resize cursors, native selection and no duplicated or stranded pointer after route changes.

Exercise rapid navigation, repeated row hover, interrupted dialogs, message bursts and reconnect during transitions. In reduced-motion mode assert no count-up, parallax, pointer tracking, looping shimmer or animated scrolling. Content and controls must be immediately available. Under normal motion compare duration and easing with the [interaction specification](../design/INTERACTION_SPEC.md), inspect a performance trace for layout thrashing and ensure transitions never gate input.

## Reporting

Replay a 2,000-event synthetic burst separately from the measured pilot intake. Record worker concurrency, limiter settings, CPU, memory, queue age, p50/p95/p99 latency by stage, errors, backlog drain time and observed effects. Distinguish local processing from provider waits. Never infer production capacity from a fixture service.

Attach the revision, environment manifest, exact commands, test counts, failures, quarantines, skips, browser traces and redacted evidence to the run. Fail a required suite with zero executed cases or missing coverage. A retry passing after failure is a flake requiring investigation. Release requires all critical journeys, safety checks and integration gates to pass and visual changes to be reviewed. Document unresolved dependencies separately from defects.
