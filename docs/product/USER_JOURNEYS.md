# Journeys and acceptance walkthroughs

Each walkthrough uses isolated test data. Link actions to a trace alias, current case version and operator when applicable. Inspect both the customer and operations view afterward.

## Missed call → new attempt

1. Ingest an eligible unreachable event twice, once by poll and once via a verified webhook. Observe one conversation and a single opening question. Verify the web session belongs to the recipient.
2. Customer selects language, date and available slot. Resolve “kal” against context and local time, then show the full date and timezone. The customer can change a selection before confirming.
3. Confirm once, go offline and reload. Restore the stored turn and pending operation. Show a scheduled reattempt only on conclusive evidence. A timeout stays under review. The dashboard gains at most one rescue and no delivery.
4. If the customer never responds, run expiry with and without a reminder. Confirm suppression or later replies cancel outstanding work.

## Wrong address → specialist

Ask for the missing house number or landmark in the current language. Validate the six-digit Indian PIN locally and then verify serviceability against the authoritative source. Preserve original script. If two gates are plausible, pause. A specialist opens the review queue, checks the reason, takes over and asks a clarifying question. A second operator loses the claim. Confirm a private corrected summary before any update. Confirm a separate reattempt only if eligible. Resume from fresh state after handoff. A changed address alone earns no rescue.

## Denial, refusal and STOP

For an unrecognized order, disclose no details and request identity review. Distinguish refusal from a timing or COD problem. Offer only supported choices. Never request payment credentials. Confirm the implications of a return separately before authorizing it. During any open turn send STOP. Observe the local block immediately, cancellation of unsent work, no new reminders and a separately tracked provider sync. Keep an already-dispatched uncertain operation visible.

## Shift change and audit

Filter by brand and oldest waiting case. Open the conversation from its timeline, compare proposed action with evidence, and take ownership. If another operator changed it, reload without sending. Follow the operation ID through first dispatch, timeout and readback. Reopen the same filtered queue with scroll position restored. A read-only auditor can inspect sanitized history without seeing a reply box or credentials.

## Brand change

An administrator previews disabling prepaid for one brand and saves a versioned update. Trigger an old offer in that tenant. Reject at dispatch and explain changed options. Another brand stays unaffected. Confirm the audit entry shows actor and versions. Revert through a new revision.
