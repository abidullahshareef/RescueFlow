# Dellivery NDR Rescue
## Pilot discovery and scope

**Decision.** Start with a chat pilot for cash-on-delivery (COD) shipments. Give customers a way to fix a failed delivery while the courier can still act. Keep the NDR desk in control of exceptions.

### Who needs what today?

About 18% of COD shipments fail on the first attempt, generating a non-delivery report (NDR). A 40-person Gurugram desk calls customers from a spreadsheet, reaches about 35%, and often reaches them too late. Each return to origin (RTO) costs the brand ₹150–200 in freight.

Customers need a quick way to correct details or decline delivery in their language. Desk agents need a shared timeline and immediate takeover. Couriers need one accurate instruction in the transport management system (TMS). The ops lead and brands need evidence that more parcels arrive at an acceptable cost.

### What the pilot covers

- Poll the paginated TMS feed, deduplicate by tenant and NDR ID, and start a WhatsApp-style web chat within 30 minutes of the failed attempt. Track historical imports separately. In the pilot pack, 613 of 2,000 events lack a language preference. Offer a language choice and adapt to English, Hinglish, Hindi or Tamil as the customer replies.
- For unreachable customers or future delivery requests, collect a date and slot. Offer today through three days ahead in IST, excluding Sundays. For address issues, collect the house or flat number, street, landmark, city and six-digit pincode. Check serviceability with the TMS. Preserve other details if the customer corrects one field.
- For cash shortfalls, offer prepaid. The TMS sends the link. For disputed orders, clarify once and respect a confirmed refusal. Read back the proposed change and get explicit confirmation before committing it. A correction invalidates the prior confirmation.
- Send one reminder after silence, then hand off to the desk. Pause automation on takeover. End abusive exchanges politely without changing the shipment. On STOP, immediately suppress outreach, cancel reminders and register the opt-out in the TMS.

**Outside scope.** Live WhatsApp provisioning, voice calls, payment collection, route changes and refund decisions. Never promise refunds, discounts or free delivery.

### Four-week scorecard

| Measure | Definition and target |
|---|---|
| RTO rate | Returned shipments / all pilot COD shipments with final status. Verify the baseline cohort with ops before comparing 31% with the target below 24%. |
| Re-attempt success | Delivered on first re-attempt / shipments with a completed first re-attempt. Target above 70%. |
| Resolution time | Median time from failed attempt to verified resolution, under two hours. Report pending cases and their age separately. |
| Outreach | Target 100% of eligible new NDRs messaged within 30 minutes. Track reply rate separately from outreach and compare with the desk’s 35% reach. |
| Rescue and cost | Track confirmed recovery actions separately from actual deliveries. Divide pilot operating cost by distinct NDR shipments subsequently delivered. Investigate costs above ₹10 per rescue. |

### Launch risks and week-one checks

A lost response can hide a successful booking. Persist one idempotency key per confirmed action, reuse it on retries and reconcile the TMS timeline before declaring success. Respect the 30 requests/minute per-key limit and reserve capacity for customer actions. Keep personal data out of model inputs and logs.

Compare pilot and matched manual cohorts by brand, failure reason and attempt number. Review duplicate bookings, opt-out violations, wrong slots and overdue handoffs daily. Pause affected automation on a duplicate or post-opt-out message. Agree reminder timing, desk coverage and the source of final delivery outcomes with ops before rollout.

*Sources — Dellivery pilot pack v1.1, client brief, kickoff transcript, NDR events and sample conversations, plus the [TMS sandbox reference](https://d2fx6o52qv8n2b.cloudfront.net/).*
