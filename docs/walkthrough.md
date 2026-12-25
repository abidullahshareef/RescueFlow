# 90-second rehearsal for the candidate

Begin with a local demo workspace. Click Open demo inbox, or sign in if you set OPS_PASSWORD. For the login demonstration, show one reload and explain the difference between the desk cookie and private customer links. Never record credentials.

- 0–15s. Open 4821. Explain the outreach deadline and missing contact. Identify the demo label, frozen clock and configurable windows.
- 15–35s. Open the customer chat. Send “Kal subah kar dena.” Show the Thursday read-back. Send “Nahi, shaam ko.” Point to the superseded morning proposal. No courier write has occurred.
- 35–60s. Send “Haan, confirm.” Watch the checking state. Explain how the separate simulated courier committed, the response disappeared and shipment read-back recovered the same evening slot.
- 60–75s. Show the single verified activity entry. In Insights distinguish confirmed actions from delivered rescues.
- 75–90s. Take over another case. Explain the consent guard, the one-reminder rule and STOP. Rehearse in your own words.

## Wrong-slot incident

Pause automation. Compare the latest read-back and its version, the confirmation, action key, exact date/slot and courier timeline. Preserve evidence privately. Escalate to dispatch and obtain fresh consent before an authorized correction. Do not create another booking to test recovery. Verify the final record and check affected cases before release. In week one review outreach delays, actual replies, handoff age, duplicates, opt-outs, RTO, first retry success and delivered rescue cost. Ask ops for the missing denominators.

## Three-line description

RescueFlow helps a delivery desk recover missed COD shipments in four languages.  
Customers review changes and confirm before the courier system is updated.  
A replayable demo shows a lost booking response reconciled against courier records.

# Personal review guide

Use these questions to check your own understanding before recording a walkthrough.

1. **What problem does this solve?** Read the discovery note, explain the delay in manual calls, and distinguish an attempted contact from a reply or final delivery.
2. **What does the customer see?** Open a customer link. Select Tamil, send a valid date and morning, correct the time, then confirm. Inspect the conversation and TMS activity. Explain why a corrected proposal always needs fresh consent.
3. **Where is the AI?** Trace predict and turn in agent.mjs. Compute the matching character triples for a short payment request. Inspect the provider allowlist in model.mjs. Try a discount request. Explain the consequences of a false prediction and how confirmation limits them.
4. **Can a courier receive two bookings?** Read processTurn, finish and reconcile. Locate the persisted job ID. Run the recovery test and explain why checking the shipment after restart avoids another write. Explain the dependency on sandbox deduplication if read-back is delayed.
5. **Who is in control?** Take over, send a human response, then send STOP as the customer. Inspect suppression, the desk button and timeline. Explain why a customer URL must stay private.
6. **What remains uncertain?** Discuss unseen utterances, PIN coverage, an offline reminder timer, tenant-wide opt-outs, single-process scaling and the lack of delivered-shipment data. Review and change at least one behavior yourself, extend its test and record what you changed.

## Second-pass exercises

- Explain how 300 correct labels once hid 55 wrong street fields. Inspect the two phases of tests/evaluate.mjs and compare the actual field assertions to the gold schema.
- Run the HTTP contract test in tests/adversarial.test.mjs. Follow the card request from a fixed flag through Gemini classification and the confirmation guard. Explain why STOP needs no model or confirmation.
- Trace a request arriving after a verified booking. Find the desk review event, explain why a second booking is unsafe, and identify what the operator must check.
- Distinguish a verified request from a delivered parcel and explain which denominator the cost card uses. Show the local fallback indicator without claiming that a real model was tested.
