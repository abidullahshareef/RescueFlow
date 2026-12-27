# RescueFlow · component verification

**Phase 2 pilot · Chromium 156 on Linux.** All 54 required combinations of nine routes, three viewports and two themes rendered on the production build. The selected inbox thread added six captures. [Review the 60 captures in the browser report](Browser-review.pdf). The app ran against FastAPI, migrated SQLite, a SQL worker and a synthetic carrier. A successful render covers the checks below. Full acceptance remains open.

## Current evidence

The production workspace and chat suite passed all 13 Chromium tests in one run. The additional touch test passed separately. A second installation from the source files passed installation, type checking and production build. Its initial browser run used a stale, ambiguous text selector for Discard edits. The corrected policy test and touch test both passed against that clean build. [GitHub run 51997173818](https://github.com/abidullahshareef/RescueFlow/actions/runs/51997173818) subsequently passed documentation, Chromium, Firefox and WebKit on main after pagination, keyboard focus, toast placement and login timing fixes.

| Area | Observed result and scope |
|---|---|
| C01–C02 · Navigation and theme | The desk journey switches to dark, reloads, opens a chart table and uses Ctrl K to open a matching shipment. The matrix changes both themes with reduced motion. The normal-motion journey exercises the native transition. |
| C03–C04 · Figures and charts | Production responses populate the desk and analytics. The desktop interval table exposes 48 rows. The mobile chart aggregates pairs. Screen captures at different instants can show different rates in a rolling window. Frame budgets and individual tooltip placements still need device review. |
| C05–C06 · Search, filters, paging | Browser tests combine filters, change sort, navigate both directions, search a missing AWB, reset, inject an HTTP 503, retry and check keyboard focus and search text after closing the inspector. Admin intake in a narrow viewport checks draft preservation and a real duplicate-AWB 409. A second tab updates before the 30-second polling interval. |
| C07–C09 · Conversations | Browser tests open a synthetic thread, claim it, send one operator reply, check persisted messages, cancel and confirm resume. Backend tests cover ownership fencing. The monitor distinguishes suggestions, requests and verified effects. |
| C10–C11 · Customer actions | A phone journey schedules a time, checks zero operations before confirmation and exactly one confirmed demo effect after reload. Other tests cover Hindi STOP through reload, invalid PIN correction, address review and invalid token removal. Backend tests exercise all four locales, refusal, policy constraints, payment mode and lost acknowledgements. |
| C12–C15 · Timeline and feedback | Captures cover the inspector, activity log and worker. Tests assert case history, Escape, cancellation, loading to data, inline failure recovery, visible policy toast and focus restoration. A [touch test](../../apps/web/tests/touch.spec.ts) checks that a vertical gesture leaves the inspector open and a horizontal swipe dismisses it. Device testing, simultaneous alerts and assistive output need further checks. |
| C16 · Policies | Viewer controls are disabled. Admin edits require confirmation, survive reload and reject an old revision. A second editor test checks navigation cancellation and retention of an unsaved edit when a newer server revision arrives. |
| Automated accessibility | axe-core scanned each of the ten desktop views in both themes with tags wcag2a, wcag2aa and wcag21aa. Zero violations returned in these scans. Screen reader, forced-color, zoom and device testing remain open. |
| Server and storage | 73 pytest cases passed, with a Starlette TestClient deprecation warning. Ruff passed. A separate private-mode interpreter tested password sign-in, Secure cookies, origin rejection, disabled demo access, single-use private invitations, masked data, evaluator refusal without credential reflection and logout. Migration drift checks passed. PostgreSQL and Redis smoke runs covered login, query, repeat intake, operation receipt and counters. A disposable Redis test admitted exactly 30 of 36 concurrent fixture calls after simulating expiration of its initial quiet window and enforced a 90-second block. |
| Container smoke test | [The disposable stack](../../scripts/check-compose.sh) passed with a build-only trust bundle. Verified the PostgreSQL migration and schema check, Redis readiness, Next API proxy, sign-in and cookies from the loopback web origin, 1,900 synthetic cases, worker heartbeat and SSE delivery. Build contexts exclude host virtual environments. The web health check waits for the API configuration before login. |
| External verification | Provider contract and pilot ZIP blocked at the environment proxy. Only mocked HTTP transport and simulated effects exercised. Firefox and WebKit binaries also returned 403. The two browser projects ran on GitHub-hosted Linux runners. |

### Free hosting verification

The [local hosting check](../../scripts/check-free.sh) started the deployment entrypoint under a 512 MB memory limit against TLS PostgreSQL. It verified migrations, first-admin login, idle behavior under liveness checks, a worker wake-up, and the same account and case after container replacement without setup credentials. This was a local test. Provider provisioning and the public release still require the [hosting setup](../DEPLOYMENT.md#1-free-hosting-for-a-personal-pilot).

### Private access and metrics

The [private browser check](../../apps/web/tests/private.mjs) uses a production Next build, a migrated database, two separate browser contexts and a local test issuer. A fresh admin signs in, creates a case and receives customer messages in the inbox. A one-use link creates a separate customer session. An operator answer appears in that chat, automation resumes, and the dashboard counts one contact and zero rescues. Signing out invalidates staff access. This exercise does not deliver a real invitation.

The [private API test](../../apps/api/tests/test_private.py) compares the methods and route templates it actually used against OpenAPI with evaluation enabled. The stream requires a staff session. Its successful delivery is exercised through the web proxy. Private demo access returns 404, reused invitations return 410 and both unconnected evaluation routes return 503. [Recovery tests](../../apps/api/tests/test_api.py) compare pending and confirmed actions with the KPI buckets. The [browser journey](../../apps/web/tests/chat.spec.ts) compares the simulated carrier receipt with the filtered dashboard.

### Diagnosed and retested

- Customer hydration errors occurred only on direct route loads. The initial render now shares a route-neutral skeleton. The matrix rejects page errors, unexpected failed HTTP responses and error-level console messages.
- The animated value lacked a valid accessible role. It now exposes a single named statistic. The repeated desktop axe scans passed.
- Next compressed the event stream and delayed small messages. Cache-Control now requests no transformation. The two-tab intake check passed after that change.
- Opening a shipment used to remount the queue. Native history integration preserves the search and the active row. Live policy refreshes preserve the revision a user actually edited.
- Toast, route announcer and policy warning text appeared in multiple accessible nodes. Test locators now target the visible notice and specific actions.

The [workspace tests](../../apps/web/tests/workspace.spec.ts), [conversation tests](../../apps/web/tests/chat.spec.ts), [server tests](../../apps/api/tests) and [research registry](../design/COMPONENT_RESEARCH.md) are the evidence sources. Raw traces can include session data. Keep them local to a synthetic run.

### Reproduce the checks

Use the [local instructions](../../README.md) in a fresh checkout. Run the [verification script](../../scripts/verify.sh) with Chromium installed. The workspace test indexes the captured screens in this order.

| PNG index | PDF pages | View |
|---|---|---|
| 0 | 1–2 | Overview |
| 1 | 3–4 | Shipment queue |
| 2 | 5–6 | Inspector |
| 3 | 7–8 | Inbox |
| 4 | 9–10 | Customer |
| 5 | 11–12 | Agent monitor |
| 6 | 13–14 | Analytics |
| 7 | 15–16 | Settings |
| 8 | 17–18 | Audit |
| 9 | 19–20 | Selected thread |

With `CAPTURES` set, files follow `<width>-<index>-<theme>.png`. The report pairs light and dark pages in that order. Each page compares independent sessions at three viewport sizes. Time windows move while the capture runs.

## What the original previews revealed

Reviewed the original three [PDF boards](../design/Review.pdf) and sampled the [motion study](../design/motion.mp4) at half-second intervals across its 8.8 seconds. These are observations of artwork. The 30 fps recording cannot establish browser frame rate.

- **Overview, page 1.** Four equal-weight sparklines and a large donut repeat counts while only three priority rows fit. All three carry identical amber chips. A shift lead cannot see which case is nearest a cutoff. Check that the urgent case, reason, age, responsible party and next action are identifiable before chart inspection. Show unknown deadlines explicitly.
- **Conversation, page 2.** The decision is split among a lime takeover button, an amber footer, a suggested reply and an unassigned label. The suggestion resembles a chat bubble. Test whether an operator can distinguish model advice, customer text and verified evidence, identify ownership and predict what pressing the primary action will change.
- **Customer, page 3.** Three successful stages omit pending and stale-slot outcomes. STOP appears as a small text instruction beneath the composer. Verify accessible withdrawal during a busy or disabled composer, and give an expired slot a recoverable path without implying a booking.
- **Film.** The pointer selects a sample, opens Conversations and takes over. Only the successful branch is shown. Exercise the same sequence with keyboard, touch, a delayed acknowledgement, a competing operator and reduced motion. Observe assignment only after the server commit.

## Impact review of the 19 original documents

Paths describe the input set before revision. This review changes presentation acceptance only. Both **Obsidian Dark** and **Precision Light** are required. The earlier optional-light scope and omission of a 375 px test no longer apply.

| Original input | Design decision or assertion carried forward |
|---|---|
| [README](../../README.md) | Identify prior artwork as historical and distinguish concepts from running features. |
| [Architecture decisions](../../ARCHITECTURE.md) | Registry resolution is preliminary. Require a clean install, hydration, type checks and production build. |
| [Discovery](../discovery.md) | Keep illustrative numbers visibly separate from verified pilot observations. |
| [PRD](../product/PRD.md) | Apply both themes to R10. Retain eligibility, freshness, cohort and role requirements. |
| [User journeys](../product/USER_JOURNEYS.md) | Follow correction, dispute, offline recovery, handoff and shift change through reload. |
| [Design system](../design/DESIGN_SYSTEM.md) | Review hierarchy, typography, boundaries, overlay contrast and semantic states independently per theme. |
| [Interaction spec](../design/INTERACTION_SPEC.md) | Tie animation to actual input or receipt. Verify interruption, focus and motion alternatives. |
| [Frontend](../architecture/FRONTEND_SPEC.md) | Exercise all nine paths, mobile back navigation and stale or unavailable data. |
| [System architecture](../architecture/SYSTEM_ARCHITECTURE.md) | Exercise SSE disconnect, fallback and fresh authorization. No client calls to TMS. |
| [Backend](../architecture/BACKEND_SPEC.md) | Test version conflicts and dispatch already in progress when ownership changes. |
| [Database](../architecture/DATABASE_SCHEMA.md) | Distinguish multiple failure events for one shipment. Check message sequence and operation history. |
| [API contracts](../architecture/API_CONTRACTS.md) | Distinguish stored turn, authorized action and verified result. Preserve separate evaluator ingress. |
| [Agent spec](../ai/AGENT_SPEC.md) | Label suggestions, honor enabled languages and invalidate outdated approvals. |
| [Conversation flows](../ai/CONVERSATION_FLOWS.md) | Derive permitted controls from state, ownership and suppression. Keep terminal cases closed. |
| [TMS integration](../integrations/TMS_INTEGRATION.md) | Show uncertain effects separately from failures. Avoid manual blind resubmission. |
| [Security](../security/SECURITY.md) | Mask identifiers, revoke access on logout and keep sensitive content out of evidence. |
| [Evaluation](../testing/EVALUATION.md) | Reconcile rescue numerator against distinct eligible NDRs with confirmed reattempts. |
| [Test strategy](../testing/TEST_STRATEGY.md) | Add 375 px and theme parity to the existing browser, fault and accessibility checks. |
| [Implementation plan](../IMPLEMENTATION_PLAN.md) | Preserve approval before installation and gate release on measured results. |

## Verification workflow after approval

For each shared component, link the [research record](../design/COMPONENT_RESEARCH.md), inspected source revision, alternatives, dependency and license review, adaptations and consuming routes. Follow **research → compare → select → approve → install → implement → integrate → test → inspect → document**. Keep one implementation per shared behavior. A research selection does not earn a test pass.

Build an inventory of every rendered navigation item, link, button, shortcut, input, menu item, dialog, drawer, chart interaction and gesture by route, role and state. Give each an accessible locator, prerequisite, expected result and test ID. Compare the inventory to browser role snapshots for each state, including hidden menus after expansion. Fail on an unaccounted control, dead destination or unexplained disabled action. Check backend and audit effects independently of visible labels. Exercise repeated use after navigation, reload, offline recovery and a new session.

### Required matrix

Use Playwright on the production build in Chromium, Firefox and WebKit. The minimum is **54 combinations per engine**, before varying roles, locale, motion or network. D = Obsidian Dark, L = Precision Light. Each cell below covers both themes. P = passed render, theme, viewport overflow and runtime error checks in Chromium. The journey column remains the broader acceptance target. Use 375×812, 768×1024 and 1440×900 CSS pixels. Retain additional boundary widths in the test strategy.

| Route | 375 D/L | 768 D/L | 1440 D/L | Required journey |
|---|---|---|---|---|
| `/dashboard` | P/P | P/P | P/P | Change cohort and follow a priority case. Reconcile counts, cutoff and freshness. |
| `/shipments` | P/P | P/P | P/P | Search exact AWB, combine filters, sort, page in both directions, restore focus and filters on return. |
| `/shipments/[awb]` | P/P | P/P | P/P | Open an authorized alias, inspect masked evidence and attempts, follow the correct conversation. Deny foreign scope. |
| `/conversations` | P/P | P/P | P/P | Race claims, reject the stale operator, reply as owner, refresh and resume only when safe. |
| `/customer/[conversationId]` | P/P | P/P | P/P | Check valid and expired sessions, edit and confirm a proposal, interrupt with STOP and reload. |
| `/agents` | P/P | P/P | P/P | Inspect lag, failed jobs, retry timing and unresolved writes through a sanitized trace. |
| `/analytics` | P/P | P/P | P/P | Compare chart and tabular values. Check missing evidence, zero denominator and absent cost basis. |
| `/settings/brands` | P/P | P/P | P/P | Validate, preview, discard, save and race revisions. Prove updated policy is enforced on queued work. |
| `/audit` | P/P | P/P | P/P | Filter, page and open an immutable record. Verify restricted actor access and redaction. |

For each applicable surface test first load, populated, empty, filtered empty, stale, partial, offline, denied, rate-limited, failed, retry and recovery states. Include expected HTTP failures as explicit assertions. A stubbed failure test cannot substitute for a successful trip through the real API, persistence and worker. Keep sandbox readback evidence separate.

### Component test cases

| ID | Shared component | Required observable result |
|---|---|---|
| C01 | Navigation and page header | Every entry opens its authorized route, updates current state and moves focus appropriately. Back, forward and rotation preserve context. No sticky layer covers focus. |
| C02 | Theme switcher | Toggle each way with pointer and keyboard. Reveal originates at the toggle center and reaches all corners. Interrupt mid-transition, check final selection and focus. Reload and navigate without wrong-theme flash. Reduced motion or unsupported transitions switch instantly. Denied persistence leaves a usable session. |
| C03 | KPI and status indicators | Test digit-width changes, missing values, updates and zero. Fixed bounds, one accessible final value, explicit units and text for status. No implied delivery from a booked reattempt. |
| C04 | Charts | Inspect real samples by tap, arrows and pointer. Clamp tooltip, dismiss with Escape and compare to accessible table. Keep gaps distinct from zero. Repaint series, axes and tooltip on theme change. |
| C05 | Search and filters | Open via shortcut and visible trigger, type with IME, clear, dismiss, handle no match and delayed responses. A stale response cannot replace a newer query. Never put raw AWB in the URL. |
| C06 | Table, mobile rows and pager | Verify stable tie-breaking, disabled page boundaries and sort direction announcements. A live insert must not move the focused row. Every essential field and action remains available at 375 px. |
| C07 | Inbox and message bubbles | Switch threads during delayed loading. No cross-thread messages. Preserve reading position, show unread updates, announce once and render all four languages correctly. |
| C08 | Composer and quick replies | Test Enter, Shift+Enter, composition, visible Send, retry and double tap. Preserve a failed draft privately. Verify one stored turn and no delivery marker before receipt. Check keyboard clearance on a device. |
| C09 | AI recommendation and ownership | Distinguish proposal, evidence and effect without color. Editing never sends. Revoke a stale suggestion and block replies before claim acknowledgement. |
| C10 | Address, slot, payment and return forms | Reject invalid PIN and unserviceable address. Preserve script. Refresh expired times with timezone. Require separate confirmed choices. A mode change never implies payment. |
| C11 | Confirmation button and receipt | Cancel safely, double-submit, lose response and reconcile. Keep dimensions stable. Show a check only for the verified result. STOP immediately blocks contact even if sync fails. |
| C12 | Timeline and activity feed | Order by authoritative history across reconnect. Duplicate notifications add no rows. Trace a late outcome without reversing opt-out. |
| C13 | Dialog, drawer, menu and dropdown | Verify anchor placement, Escape, cancel, keyboard traversal, focus return, modal containment, background isolation and mobile safe areas. Change theme with the layer open. |
| C14 | Toast stack | Exercise concurrent notices, dismissal, focus pause and live announcements. No hidden actions. Critical failures remain available inline after dismissal. |
| C15 | Skeleton, empty and error states | Reserve actual content bounds, announce busy once, distinguish filtered from unavailable and retry without erasing context. No placeholder data in a live chart. |
| C16 | Policy fields and validation | Check localized field errors, dirty navigation, revision conflict and server refusal. Confirm persistence after reload and actor revision in audit. |

## Cross-cutting evidence

- **Build and diagnostics.** Record lockfile hashes, source revision, exact commands and results for clean installation, strict TypeScript, production build and startup. Fail unexpected console errors, page exceptions, hydration warnings, missing chunks, fonts or icons, failed requests and unhandled rejections. Inspect aborted requests individually.
- **Rendering.** Capture both themes with deterministic synthetic input, locale, timezone and loaded fonts. Inspect actual browser screenshots manually for alignment, emphasis, cropped glyphs, wrapping and overlays. Check document and component scroll widths against client widths during loading, after updates and with menus open. Reject horizontal overflow or clipping concealed by CSS. Check 200% zoom, 400% reflow and long Indic text.
- **Accessibility.** Run axe-core on each route and expanded state, then verify keyboard-only, screen reader, touch and forced colors manually. Require visible focus, 4.5:1 regular text and 3:1 large text and meaningful non-text contrast in both themes. Verify native text selection and disable any custom cursor on touch.
- **Performance.** Record frame timelines on a representative 60 Hz phone and desktop during theme changes, typing, filtering and interrupted drawers. Target 16.7 ms per frame. Inspect dropped frames, long tasks and layout-shift entries. Require zero loading-induced shifts. Repeat navigation and inspect listener, animation and stream cleanup. Toggle reduced motion at runtime. No action waits on an animation.

## Remaining acceptance work

The preceding acceptance cases define release criteria. A full control inventory, assistive technology testing, real-device performance traces, alternate engines, private identity integration and carrier evidence remain outstanding. Only the specific results at the top of this document have been exercised. The pilot still uses AWBs in staff routes. Use synthetic records only until opaque routing and access-log redaction have been verified.

Append one result per component, route, state, theme, viewport and engine. Record revision, test ID, role, expected and observed outcome, sanitized trace and screenshot references, inspection owner, defect, disposition and retest. Keep **passed**, **failed**, **blocked**, **skipped** and **unrun** separate. A skip needs a reason. Any missing required evidence keeps the component open. If an effect cannot meet these gates, document and verify a simpler functional alternative before sign-off.

## Revision 2 artifact checks

These are checks of proposed colors, illustration data and exported files, independent from the application matrix.

- Reviewed the [concept pack](../design/Design-review-v2.pdf) with 1440px-wide desk, queue and inbox designs, 768px tablet desk, 375px phone desk, review and private chat. The example appointment lost to another booking is absent from the refreshed choices. The shipped customer success frame is an alternate branch. Synthetic cases only.
- Counted 48 example intervals totaling 1,248 eligible events with 836 reattempts. Checked every numerator against its denominator, the displayed rounded 67.0% and aggregation into 24 mobile intervals. This verifies the drawing dataset, not the metrics API.
- Reviewed the [reveal](../design/Theme-reveal.mp4) in both directions on desktop and mobile. Video format is 1440×1024, 540 frames at 60 fps. A rendered frame rate cannot establish runtime animation speed.
- Calculated WCAG relative luminance from opaque sRGB token values. Linearize each normalized channel at 0.04045, weight by 0.2126, 0.7152 and 0.0722 and divide the lighter luminance plus 0.05 by the darker plus 0.05. The following are minimum ratios per group. No rendered AA claim. Check the actual antialiased hatching, overlaid surfaces, focus, zoom, glyphs and forced colors during implementation.

| Pair group | Pairs per mode | Obsidian | Precision |
|---|---:|---:|---:|
| Ink, secondary and muted on canvas, surface, navigation, hover, selection and three semantic wells | 24 | 5.33 | 5.31 |
| Attention, failure, advice, verified and pending on the four base surfaces and three matching wells where applicable | 23 | 8.03 | 5.45 |
| Primary label across default, hover and pressed, plus lime label on lime | 4 | 10.88 | 10.62 |
| Field edge, confirmed chart fill and focus ring on four bases, plus hatch over remainder | 13 | 3.80 | 3.49 |

Minor decorative rules do not label inputs. The chart fill token is for marks only. A control that requires a perimeter must use the field edge token. For high-contrast mode render shape, text and system outlines independently of semantic colors.
