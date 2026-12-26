# Dellivery NDR Rescue · discovery for review

**Status — evidence incomplete.** The repository was empty. The uploaded blueprint is the only first-party input reviewed. This is a greenfield pilot. No prior implementation, production results or customer data were available.

## Evidence ledger

| Input | What we could establish | What remains open |
|---|---|---|
| [Pilot v1.1](https://d2ufls9ug2ki79.cloudfront.net/uploaded/1797841775583-dellivery_pack_v1.1.zip) | Cloud proxy rejected HTTPS CONNECT with 403 before download | ZIP inventory, client brief and kickoff transcript unavailable. Zero rows inspected of the expected 2,000 events and 300 dialogues. No distribution or accuracy estimates. |
| [TMS documentation and sandbox](https://d2fx6o52qv8n2b.cloudfront.net/) | Same proxy failure. Eight operations and 30 requests/min/key are reported in the supplied blueprint | No verified auth, payloads, timeline semantics or idempotency horizon. No tenant or key created. |
| Design references | Carganix and Mpillar pages blocked at CONNECT. Brief describes desired characteristics | Original compositions use graphite surfaces and the supplied lime accent. All values and dialogues in visuals are synthetic. |

**Intake before sign-off.** Upload the original ZIP via an approved private channel or enable its host. With approved access, fingerprint the archive, safely inventory files and reconcile brief vs kickoff instructions in a decision log. Count parsed, duplicate, invalid and unlinked records. Cross-tab reason by brand and language, repeated attempts, elapsed times, missing slots and PII. Review all dialogues for corrections, consent, negation, switching and permitted actions using the [protocol](testing/EVALUATION.md). Replace provisional mappings with evidence. Inspect official schemas and tenant creation instructions before creating an isolated sandbox. Verify documented reads and authorized disposable writes. Record disagreements and revisit the scope.

## Problem and current workflow

The brief describes 2,000 D2C brands, roughly 18% first-attempt failure for cash on delivery and ₹150–₹200 per return to origin (RTO). These are planning inputs. The proposed pilot cannot establish savings from these figures alone.

Known outline: attempt fails → transport management system (TMS) records non-delivery report (NDR) → another attempt or return may follow. Unknowns include who contacts the customer today, the cut-off for intervention, how a correction is verified and how agents learn that a write succeeded. Validate each with operations. A missed call, a disputed order and a wrong gate need different responses. A mistaken return or double booking can cost more than a missed opportunity.

## Decisions to test

Start with secure web chat, a monitored queue and evidence-backed TMS actions. Count confirmed reattempts independently of final delivery. Route weak or conflicting evidence to a human. Confirm with the client who may approve returns, the customer authentication channel, consent scope, brand defaults, time zones, reminder timing, applicable retention and the comparison cohort for impact. Until clarified, restrict outbound delivery, reject unverified changes and keep live traffic disabled.

See [requirements and risks](product/PRD.md) and [review plan](IMPLEMENTATION_PLAN.md).
