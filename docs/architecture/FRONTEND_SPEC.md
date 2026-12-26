# Frontend contract

Next.js App Router with separate operations and customer layouts. Server components handle access boundaries, shell and initial snapshots. Client islands own interactive tables, chart inspection, composer and SSE. Use TypeScript strict mode and generated contracts. Keep privileged credentials server-side. Review the [boards](../design/Design-review-v2.pdf), [design system](../design/DESIGN_SYSTEM.md) and [interaction rules](../design/INTERACTION_SPEC.md) together.

## Route acceptance

| Path | Primary work | Critical state and exit |
|---|---|---|
| /dashboard | Date and brand, events, contacted, resolved, rescued, rate, time, pending review, failures, modeled avoidance, activity and trend | Prioritize urgent deadlines, ownership and the measured rescue cohort. Below queue show remaining indicators and recent changes. Each metric opens underlying cohort or formula. |
| /shipments | Exact AWB search, reason, status, conversation state, language, brand and date. Sort by age, priority or arrival. Cursor paging. | High priority first for imminent verified cutoff or uncertain action, then earliest waiting. Unknown deadlines explicitly marked. Preserve filters and back position. |
| /shipments/[awb] | Masked customer, brand, reason, carrier and conversation states, outcome, chronological merged timeline | Use a scoped opaque AWB alias in links to avoid raw identifiers in logs. Resolve against authorized result. Open conversation or inspect read-only operation attempts. |
| /conversations | Inbox, separate thread and shipment inspector. Language, owner, decisions, proposal, outcome and action history | Claim, reply, resume or refresh conflict. A suggestion is an editable draft, never automatic consent. |
| /customer/[conversationId] | Isolated web chat with contextual greeting, language choice, suggested replies, address, landmark, PIN, date, time, prepaid and STOP | Validate session before details. Show review before write. Restore stored messages after refresh. Handle expired links privately. |
| /agents | Worker heartbeat, live cases by state, jobs, retry deadlines, uncertain and failed writes | Follow redacted traces to source. Never expose a blind retry button. |
| /analytics | Rate, RTO and outcome trends, failure, language, brand, time, spend and savings | Display eligibility, cutoff and [formulas](../product/PRD.md). Link to table and matched cohort. |
| /settings/brands | Validated tone, supported languages, permitted actions, reminder window, timezone and rule choices | Preview effect, save a new revision, handle conflicts, guard unsaved navigation. Server enforces policy. |
| /audit | Chronological actor, action, target alias, decision, time, trace and revision | Filter by date and action, inspect redacted evidence. No editing. |

## Layout bounds

- ≥1280px use horizontal navigation, a queue with optional inline inspector and a two-column conversation and decision view. From 1024 to 1279 use compact links or More and move details to a sheet. Preserve at least 400px for a desktop thread.
- 768–1023 use a top navigation trigger, urgent strip, chart, condensed rows and a dedicated thread view. At smaller widths use one pane with explicit Back, stacked rows for shipments and a bottom sheet for filters. No hidden status or inaccessible columns. Reflow all essential fields without horizontal scrolling.
- At 320px keep 16px gutters. Allow single-column KPIs and wrapped labels. Limit bubble width to 88%, permit breaks in long identifiers. Size chat to the dynamic viewport with safe-area padding. Keep input visible above the software keyboard. Full-screen modal on narrow views. Validate touch, zoom and text scaling.

## Data contracts and accessibility

Use TanStack Query for remote cache and Table for server sorting and pagination. Scope keys by mode, tenant, actor, resource, filters and cursor. Persist safe filters only. Keep drafts in memory per case and clear on identity change. Use React Hook Form with Zod for local hints and show authoritative server errors. Own the shadcn/ui composition over accessible Radix primitives. Lazy load only the required ECharts modules on the desk and analytics views. Expose equivalent HTML tables and textual summaries.

Subscribe after snapshot with its stream sequence. Invalidate matching queries on newer events, coalesce bursts, reset on expired cursor and fall back to visible 15-second refetch while disconnected. On return from background, reauthorize and refetch. Never infer a business result from SSE connectivity. Avoid optimistic ownership, schedule or payment changes. Uncertain writes show status and an evidence link. Distinguish empty, filtered empty, denied, offline, partial failure, rate-limited and stale states. On auth loss clear scoped caches and stop streaming.

Use landmarks, skip links, logical headings, labeled forms and a polite live region for new messages. Do not replay all history on refresh. Restore row focus after detail view, guard dialog focus, expose names for icon controls and set lang per message. Support IME composition before Enter, Shift+Enter for line break and a visible Send button. Never require hover. Meet the [test matrix](../testing/TEST_STRATEGY.md).
