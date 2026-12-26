# Conversation lifecycle

Proposed state chart for one NDR conversation. Examples use synthetic messages. Confirm the taxonomy, retry windows, slots, language preferences and reminder timing against the pilot pack and sandbox before implementation.

```mermaid
stateDiagram-v2
    [*] --> CREATED
    CREATED --> CONTACT_PENDING: eligible
    CONTACT_PENDING --> ACTIVE: greeting available
    ACTIVE --> WAITING_FOR_CUSTOMER: question posted
    WAITING_FOR_CUSTOMER --> REMINDER_SENT: reminder posted
    REMINDER_SENT --> ACTIVE: reply
    WAITING_FOR_CUSTOMER --> ACTIVE: reply
    ACTIVE --> OUTCOME_COLLECTED: explicit agreement
    OUTCOME_COLLECTED --> ACTION_PENDING: authorized
    ACTION_PENDING --> ACTION_CONFIRMED: TMS verified
    ACTION_CONFIRMED --> RESOLVED: receipt recorded
    ACTION_CONFIRMED --> ACTIVE: next request
    ACTION_PENDING --> FAILED: definitive failure
    FAILED --> HUMAN_REVIEW: intervention
    ACTIVE --> HUMAN_REVIEW: takeover
    HUMAN_REVIEW --> ACTIVE: authorized resume
    ACTIVE --> CLOSED: end
    REMINDER_SENT --> CLOSED: expired
    ACTIVE --> OPTED_OUT: withdrawal
```

## Transition rules

The diagram illustrates typical paths. The following allowlist includes interruptions. All other transitions are invalid. Reject stale or illegal commands, record a reason and reload current state. Never advance to success based on elapsed time.

| From | Allowed next state and evidence |
|---|---|
| CREATED | CONTACT_PENDING after eligibility checks. CLOSED for an obsolete event. |
| CONTACT_PENDING | ACTIVE once the greeting is stored for the authorized channel. FAILED if opening permanently fails. |
| ACTIVE | WAITING_FOR_CUSTOMER after posting a question. OUTCOME_COLLECTED after validated agreement. CLOSED for a safe local end. FAILED for unrecoverable processing errors. |
| WAITING_FOR_CUSTOMER | ACTIVE on reply. REMINDER_SENT once after a successful reminder post. CLOSED at expiry if reminders are disabled or ineligible. |
| REMINDER_SENT | ACTIVE on reply. CLOSED on expiry with no reply. |
| OUTCOME_COLLECTED | ACTION_PENDING in the authorized transaction. ACTIVE if fields change before dispatch. |
| ACTION_PENDING | ACTION_CONFIRMED with matching evidence. FAILED after a definitive rejection. ACTIVE if cancellation won before dispatch. Unclear results remain pending through reconciliation, then enter review if unresolved. |
| ACTION_CONFIRMED | RESOLVED after recording the verified result and receipt. ACTIVE for another distinct request. |
| FAILED | HUMAN_REVIEW for recovery or CLOSED after an audited disposition with no outstanding write. |
| HUMAN_REVIEW | ACTIVE on explicit operator release with fresh state. ACTION_CONFIRMED after reconciling an existing successful operation. OUTCOME_COLLECTED on an operator-approved, customer-confirmed proposal subject to identical policy. CLOSED after audited safe disposition. |
| RESOLVED, CLOSED, OPTED_OUT | Terminal. Do not reopen on replay. A later STOP still records suppression and sync independently of a completed case. |

**Interrupts apply from every nonterminal state.** Withdrawal immediately enters OPTED_OUT. Takeover or unsafe ambiguity enters HUMAN_REVIEW. In review, retain inbound turns, cancel unattended jobs and block autonomous contact and new writes. Check ownership independently of state throughout manual actions. Resume requires authenticated release, no suppression, no uncertain operation and review of newly arrived turns. Never replay a stale draft. An already dispatched write may complete after takeover or STOP. Record and reconcile its outcome without restarting automation, sending an unsolicited message or overwriting the interrupt.

**Timers.** Store one durable reminder allowance per conversation. Schedule only when waiting and enabled, using the approved brand delay, quiet hours, expiry and timezone. On inbound reply, ownership change, closure or withdrawal invalidate the scheduled job. A later eligible prompt may schedule the unused allowance. At execution lock and verify prompt version, latest inbound sequence, consent, ownership, expiry and unused allowance. Atomically record the single reminder and consume the allowance. Dispatch through a deduplicated channel outbox with a final suppression check. Here REMINDER_SENT means committed to the web conversation. Track any external delivery receipt separately. A send attempt is no proof of delivery. Expiry and reminder jobs are distinct. Neither can schedule delivery or RTO.

## Failure-specific paths

| Proposed category | First question | Resolution and fallback |
|---|---|---|
| ADDRESS_ISSUE | “What should the courier change in your delivery address?” | Ask only for missing fields, including a landmark where needed. Validate PIN format and serviceability. Show a private review step, confirm, update and verify. Offer an eligible reattempt separately. Route unsupported destinations to review. |
| CUSTOMER_UNREACHABLE | “Would you like to choose another delivery time?” | Resolve relative dates in the shipment timezone. Show verified available choices with full dates. Confirm the exact selection, recheck and schedule. Refresh expired slots. |
| CUSTOMER_DENIED | “Were you expecting this delivery?” | Distinguish an unrecognized order from an inconvenient time. Avoid disclosing order details to a possible wrong recipient. Escalate disputed identity, suspected fraud or an unrecognized order. |
| REFUSED_DELIVERY | “Would another time help, or do you want to decline this order?” | Clarify reason once without pressure. Offer prepaid only for eligible COD concerns. Explain and separately confirm an authorized return. Escalate payment disputes. |
| OTHER_SUPPORTED_FAILURES | Use the verified reason-specific question only after mapping. | Keep unknown reasons in review until mapped. Do not assume every exception is customer-resolvable. |

## Example turns for review

| Customer | Appropriate next step | Prohibited inference |
|---|---|---|
| “Tomorrow after lunch, maybe.” | “Which available time would work for you?” Show verified options for the resolved date. | No automatic booking. |
| “घर का नंबर गलत है।” | “कृपया सही मकान नंबर बताएं।” Preserve the supplied number exactly. | No rewriting other address fields. |
| “Kal nahi, parso aa sakte ho?” | “Parso ka kaunsa available slot aapko suit karega?” Display the full date. | Do not book tomorrow. |
| “நான் இந்த ஆர்டர் செய்யவில்லை.” | “உங்கள் புகாரை எங்கள் குழு சரிபார்க்கும்.” Use only once review is recorded. | No details or automatic return. |
| “STOP” during a pending write | Record withdrawal immediately. Show a local opt-out status without a new outbound message. | No promise to undo an in-flight action. |

A bare “yes” can confirm only one current, clearly stated proposal from the same authorized participant. A reply containing a correction invalidates the old summary. Test every path with stale replies, duplicate deliveries, language switches, operator takeover and opt-out.
