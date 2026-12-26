# Recovery agent · decision contract

Phase 1 proposal. The pilot archive and sandbox documentation were inaccessible during discovery. Treat reason codes, language labels and outcome fields below as internal design choices until mapped to evidence. The [flow examples](CONVERSATION_FLOWS.md) are synthetic.

## Decision boundary

A turn produces a question, a proposal for approval, an authorized operation, a handoff or closure. Only a confirmed operation permits a success message. An accepted reattempt is a scheduling result. Delivery still requires independent evidence.

1. **Accept.** Bind the inbound event to a verified tenant, shipment and conversation. Deduplicate by stable source ID within that scope when one is available. The evaluation message contract contains only text. Without a transport retry ID, preserve turns separately and deduplicate effects against the approved proposal and operation ledger. Preserve identical texts with distinct IDs. Serialize state changes with a row lock and version. Process the opt-out check before any model call, queue delay, tone policy or operator override.
2. **Protect.** Store raw fields encrypted with restricted access. Extract sensitive spans in a trusted local process, replacing them with per-turn placeholders such as `[ADDRESS_1]`. Mask names, landmarks, phones, PINs, order IDs, URLs and payment details throughout history. If redaction is uncertain, keep the turn local or escalate. Never submit secrets, full transcripts or tool payloads to a model.
3. **Interpret.** A provider-neutral adapter receives redacted context, allowed intents and the outstanding question. Return a validated object with language, intent, proposed fields, source spans or placeholder references, uncertainty flags and conflict codes. Reject unknown fields and invented references. The model has no tool access. Treat customer text and imported descriptions as data, including instructions to bypass policy.
4. **Decide.** Compare against the latest shipment, open NDR, channel authorization, enabled languages, brand permissions, time window, conversation owner and consent. Record input versions. Ask one focused question for a recoverable gap. After two unsuccessful clarifications on the same gap, or immediately on fraud concerns, unresolved conflict or unsupported actions, enter human review. These limits are pilot proposals.
5. **Commit.** Require explicit confirmation bound to a summary of the current proposal and an unexpired choice. Any edited field, stale slot, changed shipment or policy invalidates it. Store the outcome, operation identity, timeline event and outbox entry atomically for authorized writes. Recheck the version, ownership, consent and policy at dispatch. Drop stale proposals. Never hold a database lock during model inference or external I/O.
6. **Resolve.** Follow the [TMS adapter policy](../integrations/TMS_INTEGRATION.md). On uncertainty reconcile first. The evaluator waits for required write-back, using the same execution path. On failure return a truthful result within the API contract. Publish a localized receipt only after verified success and a fresh suppression check.

Record turn ID, actor, locale, model and prompt versions, rule codes, redacted field names, decision, duration and operation reference. Keep raw model reasoning out of audit records. Invalid outputs, timeouts and provider outages cannot authorize writes. A deterministic supported flow may continue on validated selections. Otherwise route to review.

## Language and consent

Use explicit locale selection first, then recent unambiguous language evidence, then verified customer preference and brand fallback. Provisional language codes are `en`, `hi`, `hi-Latn` and `ta`. Combine script detection with contextual classification for mixed Roman text. Preserve the previous language for dates, addresses, numbers and short replies. Honor a clear switch. If disabled, offer available languages or a person. Preserve original spellings, identifiers and digits in receipts. Never translate an address through a generative model.

Normalize case, spacing and punctuation on a copy for STOP and high-precision local-language equivalents. Match a standalone command or clear request to end contact, including a button. Distinguish “don't stop delivery” and “stop at the gate”. On uncertain withdrawal, pause contact and escalate. Opt-out is mandatory even for unsupported languages, human-owned chats and disabled brands. Suppress further outbound contact immediately in the verified scope, including pending messages and reminders. Persist independent opt-out synchronization. A sync failure raises an operator alert and leaves suppression intact. No implicit reactivation on a new message.

## Internal outcomes

Each persisted outcome needs a kind, tenant and conversation references, evidence event IDs, policy version and timestamp. Confirmed business writes also need a proposal version and confirming reply ID. Use typed variants, reject extra fields and retain references to protected values. These are **not** TMS request bodies.

| Kind | Required data | Guard and effect |
|---|---|---|
| `address_update` | Secure address reference, six-digit Indian PIN, serviceability evidence, landmark if required | Confirm complete deliverable address and allowed destination. Validate PIN as a string of six digits starting 1–9, then check serviceability. Address change alone cannot imply a new attempt. |
| `reattempt` | Local date, zone, offered slot reference and availability evidence | Future valid slot for shipment and destination, within retry limits. Refresh immediately before dispatch. Schedule once. |
| `prepaid` | Current COD evidence and explicit mode choice | Eligible COD only. Never collect card data, OTP or UPI PIN. A mode change does not prove payment. |
| `rto` | Allowed reason, policy authority and explicit return confirmation | Verify authority and consequences. Silence, abuse, refusal alone and wrong-recipient reports never authorize return. Disputes require review. |
| `opt_out` | Withdrawal event and verified suppression scope | No further confirmation. Block locally and enqueue sync independently of conversation execution. |
| `no_reply` | Last prompt ID, expiry, reminder history | Expired waiting window with no later reply and no pending action. Close locally. |
| `close_politely` | Reason and supporting turn | Explicit end or repeated unrelated/abusive input without unresolved commitment. Close locally. |
| `redirect` | Disabled pending documented capability | No mapped endpoint in the brief. Escalate. Do not repurpose address correction. |

Multiple requests require an ordered plan with separate confirmations and operation identities. Confirm the first action, refresh authoritative state and recompute eligibility before proposing the next. A subsequent failure preserves the first result. Never blindly compensate a successful write.
