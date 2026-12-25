> Historical v2 checklist. Use README and verification.md for current v4 behavior and release gates.

# Release 2 review and secure setup

## First run

Use Node 24. Unzip into a clean directory. Run npm ci and npm start. The header says Demo data. Only the sample desk opens and no credentials or paid service are needed. Switch the customer language with a suggested reply and Send. The customer browser uses the same persisted conversation as the desk. Use separate profiles to rehearse the customer and operator views.

## Server settings

1. Use the hosting platform's server-only secret manager. For a private local sandbox use an ignored .env with permissions 0600. Never paste credentials into chat, repo files, screenshots or URLs. Avoid shell history and screen recording during setup.
2. Add a fresh Dellivery test TMS_KEY, an independent high-entropy OPS_PASSWORD for user desk, and a random DATA_SECRET of at least 32 characters. Generate secrets in a password manager. Back up the encryption secret separately. Use one persistent writable DB_PATH per environment. Do not reuse a simulation database with a new secret.
3. Set NODE_ENV=production, HOST=0.0.0.0 and the platform's PORT. Use one instance with a persistent disk. The server refuses production without a key and file-backed database path. Guard the public endpoint with HTTPS, traffic limits and adequate timeouts. Disable logging of request bodies, headers, chat URL paths and reverse proxy traces. Never expose the SQLite volume.
4. Set ENABLE_EVAL=true only for judging and authorized verification. The evaluator supplies its own key and the server confines its data to that tenant. A random conversation ID authorizes its chat. Avoid sharing the link. Disable the flag after the agreed period. The web desk handles only its configured key.
5. For Gemini, independently check service access and cost first. Use a restricted Gemini API key and a model ID from the account supporting [structured output](https://ai.google.dev/gemini-api/docs/structured-output) and [Interactions](https://aistudio.google.com/docs/get-started). Set GEMINI_API_KEY and GEMINI_MODEL together. Both blank keeps local rules. Only after authorizing a live call, run the following in a private shell with the secrets injected. The script sends a fixed synthetic feature set and never prints the key.

       node --env-file-if-exists=.env tests/provider-check.mjs

   The Docker runtime omits tests. Run the probe in a private checkout using the same settings. Expect Gemini · pay and exit code zero. In a fresh sandbox chat try “Can I use a card?” and check the recorded model event before confirming. A Hybrid badge indicates configuration only. The provider counters show valid responses and failures since process start. A local fallback shows transport, HTTP, parsing or validation failure. A successful model request alone cannot book anything. The live model has not been verified.
6. Treat /health as liveness, /ready as storage and sync status. During startup wait for the inbox to populate. A retrying feed may temporarily make readiness return 503. Verify an incognito Basic Auth prompt, the desk credentials, a customer link in another profile, the fresh-tenant evaluator and persistence after restart. Allow one request at a time per conversation with generous timeouts. Do not cache chat responses.

## Availability and handoff

The deployment target is an always-on Node 24 service with a persistent volume. No provider or plan has been selected. Before relying on any free allowance, verify disk persistence, sleep and cold-start policies, credit expiry, egress to the TMS, request timeouts, custom ports and TLS. Idle suspension delays reminders and polling. Confirm access through January 31 and monitor both health routes and actual feed freshness. No uptime or zero-cost guarantee is established.

Abid initializes his own fresh repository and reviews the source. Keep real history of reviewable changes. Suggested review order is discovery and scope, TMS and recovery, agent and safety, desk and customer UI, then verification and deployment. Never backdate commits. Check ignored files and staged content before making any repository public. Confirm the earlier December 26 23:59 IST planning deadline against the dashboard. Review links before submission because they lock. Record your own explanation of the code and trade-offs.

## Review map

- agent.mjs implements the policy, multilingual templates and field extraction. model.mjs is the only model egress point. Its payload is composed entirely from fixed labels. No raw reply, order, address or phone is interpolated.
- tms.mjs handles rate, retries and read-back. server.mjs owns encryption, local state, authorization and the timer. Trace one turn from inbound through processTurn, finish and reconcile. Confirm why a duplicate YES cannot book a new job.
- public/app.js renders data from polling. Compare performance cards with persisted status and timestamps. Corrections after verification are queued for review without a second automated write. The desk can reply but cannot undo a courier action from this pilot.
- BRAND_POLICIES is JSON keyed by exact brand name. Friendly tone adds a localized greeting. Formal is neutral. Language is a fallback when the customer has no preference. Allowed actions constrain proposals. Unsupported changes go to the desk. STOP always wins. Policies are captured on case creation.
- PILOT_COST_INR is the total spend for this cohort. DELIVERED_RESCUES is an optional operator-verified count for the same period. The desk separately divides spend by verified recovery actions and by this external delivered count. Missing data shows no invented cost. A payment-link event does not imply payment or delivery.
