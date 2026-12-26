# Recovery engine

The web and operator flows use the same Python decision engine. Suggested actions belong to the current turn. Their labels come from the same locale catalog as the parser, so clicking a suggested reply and typing its exact text take the same path. English, Hindi, Hinglish and Tamil can be selected by sending the language name, including हिंदी or தமிழ். Clear language changes in free text are recognized heuristically. Dates, selected controls and address input preserve the previous language.

## What the engine can do

| Case | Try in the synthetic environment | Guard |
| --- | --- | --- |
| Unreachable customer | Send “कल सुबह”, “Kal subah”, “நாளை காலை” or “Tomorrow morning”. Review the calendar date before confirming. | Interpret relative dates in Asia/Kolkata. Confirm only a date and slot still offered. |
| Address issue | Choose Update address, send a fictional street address, PIN 560001, then a landmark. Review the proposal. | Preserve spelling. Normalize decimal PIN digits. Require a supported PIN and a separate landmark. No implicit schedule change. |
| Customer denies the order | Answer No to the recognition question. | Route to an operator without returning the shipment. |
| Refusal | Select Return to sender and read the consequences before choosing Confirm return. | A bare yes cannot initiate a return. |
| COD concern | Choose Switch to prepaid and confirm the payment mode. | No collection of payment details or claim of payment. |
| Stop contact | Send STOP at any stage. | Immediately suppress locally, queue opt-out synchronization and send no automatic reply. |

The demo uses a three-day rolling calendar and the synthetic service area in `workflow.PINS`. These are fixtures, not carrier data. Without demo PINs, the caller must supply verified serviceability in `verified_pins` and actual future `available_dates` and `available_slots`. Revalidate the specific combination with the carrier at dispatch. The official pilot taxonomy and TMS payloads remain unverified. No live carrier request is issued by this module.

## Decision boundary

- `greeting` opens a clean flow. `decide` consumes trusted server context and the latest inbound message. Persist its new context in encrypted storage. Never return that context wholesale. It can contain a delivery address.
- A proposal lasts 15 minutes. Editing a choice invalidates prior consent. Policy, slot and PIN availability are rechecked on confirmation. Unrecognized or conflicting input prompts clarification, then review if unresolved. A reminder is copy only. The API owns scheduling, deduplication, suppression and cancellation.
- An authorized decision returns an internal action for the outbox. Only call `receipt` after verifying the effect in the carrier ledger. Keep uncertain operations pending for reconciliation. A receipt for an address change or payment mode change does not authorize another operation.
- The API serializes turns and checks ownership and case version. Human takeover disables automatic replies. An operator can edit the localized question returned by `suggestion`. Resume starts a new flow.

## Optional model assistance

The default path runs locally with deterministic language detection, parsing and policy checks. To enable the optional classifier, configure **RESCUE_MODEL_URL** with an approved HTTPS chat-completions endpoint, **RESCUE_MODEL_NAME** with its model identifier and **RESCUE_MODEL_KEY** in the API secret store. Restrict network access to that provider. The included HTTPX adapter expects the OpenAI-compatible chat completions protocol. Alternative adapters implement `IntentProvider.infer`.

The model sees a language code and predefined cue names only, such as unavailable and availability for “I am away from home”. No raw message fragments, identifiers, addresses, AWBs or conversation history are supplied. Only unrecognized opening turns with multiple cues qualify. STOP and disputed identities bypass inference. A valid hint can ask about scheduling or address correction, or route to a person. It cannot confirm, return, take payment, send a message or execute a tool. The caller checks the version after inference. Missing credentials, an invalid label, a provider error or a three-second timeout return control to the local parser.

## Verification

From `apps/api` run `uv run --frozen python -m pytest -q tests/test_engine.py`. The tests use synthetic turns, a fixed calendar and stubbed provider responses. They verify all four locale paths, proposals, interruptions, stale data, missing availability, privacy and provider failures. They do not measure accuracy on the unavailable pilot pack or establish external model connectivity. Review colloquial variants and translations with native speakers before opening a pilot to real customers.
