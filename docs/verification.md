# Release 4 verification — 25 December 2026

This report supersedes the earlier in-memory-only check. The complete v4 source archive was verified by checksum, extracted into a fresh writable folder, and tested with Node 24. The default npm cache was unavailable in the test environment; a clean `npm ci --cache /tmp/rescueflow-v4-npm` succeeded with the supplied package lock. Clean build/typecheck, formatting check and **19/19 automated tests** passed. In addition to core and adversarial cases, tests verify login, polling 12 times, expiration, logout, rate throttling, cross-origin rejection, customer isolation, mock Gemini 503 retry, lost-response reconciliation, disk restart and concurrent confirmation.

Chromium end-to-end passed the new sign-in and logout flows, reload persistence, invalid credentials, shipment 4821 correction, pending and confirmed UI, responsive widths 320/390/768/1280/1440, keyboard interactions, draft retention, takeover and offline error handling. The visual sign-in, inbox and customer screens were inspected. Synthetic demo screenshots are in `docs/screenshots/`. The Playwright browser download was blocked in the test environment, so the checks used an existing locally installed Chromium binary; the standard Playwright installation remains the recommended process for other environments.

The exact judge-shaped evaluator routes were also tested with a fresh sandbox tenant: REATTEMPT_SCHEDULED, CUSTOMER_OPTED_OUT, PAYMENT_LINK_SENT, RTO_CONFIRMED and ADDRESS_UPDATED were each verified exactly once. The separate live-browser check against a new official test tenant verified payment-link write-back, takeover, pagination, stored metrics and timeline restoration after restart. The independent development replay matched 300/300 supplied action labels, 55/55 each street/landmark/PIN, 97/97 date and slot, and 11/11 invalid PIN corrections. These are development examples, not an unseen holdout or 300 TMS writes.

Outstanding: live Gemini classification with the user's credentials, local Windows launch after migration, Docker/hosted CI, valid repo publication, persistent public hosting, incognito verification and continuation through January 31. No keys, raw pilot data or actual customer screenshots in this ZIP. No paid service, repository push or contest submission occurred.

## Prior evidence, v3 only

# Release 3 — verified checks and limitations

23 December 2026. The self-contained v3 source was recovered from its verified archive and extracted into a writable, fresh folder. `npm ci`, build/typecheck, lint and all 17 automated tests passed on Node 24. A second browser run found and fixed a duplicate DOM id between the status filter and the live status banner. A regression test checks ID uniqueness. The updated browser flow passed on Chromium, including the intermediate verification status, responsive widths 320/390/768/1280/1440, draft retention, takeover, offline error/retry, and keyboard/motion handling. Older screenshots are omitted because v4 replaces the interface. A separate fresh-tenant live browser run also passed sandbox payment-link verification, human takeover, pagination, persisted metrics and timeline recovery after server restart. No live model or public deployment was attempted.

| Gate | Evidence |
| --- | --- |
| M1 discovery | Two-page A4 note preserved from the previous verified rendering. |
| M2 transport | Shared SQLite rate pacing, 429/500 retry, mismatched verification, synthetic response lost after commit, crash/restart and concurrent confirmations passed. Five fresh sandbox write-backs verified once each. |
| M3 chat | Versioned proposal correction, Hinglish 4821 morning-to-evening exchange, explicit consent, stale version, IST midnight, invalid PIN, multilingual refusal/STOP and one reminder tested. |
| M4 write-back | Evaluator HTTP tests and fresh tenant TMS events: REATTEMPT_SCHEDULED, CUSTOMER_OPTED_OUT, PAYMENT_LINK_SENT, RTO_CONFIRMED and ADDRESS_UPDATED, each verified exactly once. |
| M5 ops desk | Browser flow and HTTP take-over, reminder, handoff, status banner, filters and responsive widths tested; fresh-tenant browser payment/takeover and restart passed. |
| M6 safety | Mock HTTP provider contract and fixed feature-label masking tested; real Gemini API remains unverified without credentials. |

## Development dataset replay

Run `npm run evaluate -- /private/sample_conversations.jsonl /private/pins.json` using the official pilot pack outside the repo. The optional second input is a private serviceability map previously obtained from the test sandbox. Prediction receives input turns only; labels are compared afterward. Result: 300/300 action labels, 97/97 dates and slots, 55/55 street, landmark and PIN fields, 11/11 invalid PIN corrections. These are supplied development examples used during implementation, not a held-out test or 300 actual shipment mutations.

## Reproduce

Use Node 24, `npm ci`, `npm run build`, `npm run lint`, `npm test`, `npx playwright install --with-deps chromium` and `npm run e2e`. Set `CHROMIUM` to an installed Chromium binary if needed. `node tests/sandbox.mjs --fresh` and `node tests/live-browser.mjs --fresh` create independent disposable sandbox tenants and modify only those records. Never use a production tenant. The final test used the actual sandbox and the judge-shaped eval interface, not a fabricated success.

## Remaining release gates

Review the code and walkthrough personally, create a fresh public repository with accurate commit history and no secrets or PII, configure live Gemini and actually verify the provider, run hosted CI and Docker/host checks as appropriate, deploy using persistent storage, enable the evaluator flag for judging, verify the exact public link incognito and confirm account availability through January 31. Actual hosting, model calls, hidden-test scores, and contest acceptance remain unverified. Check the signed-in countdown because the public rules and dashboard disagree on the submission date.
