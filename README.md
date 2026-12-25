# RescueFlow AI · v4

## Upgrading from the Windows v3 project

See [Windows quick start](docs/windows-quickstart.md) for the direct ZIP migration.

Stop the old process with Ctrl+C before using its database. Keep the original folder as your backup. Extract this project into a new folder. From the new folder run npm ci. Copy the active .env file and your data into the new folder before starting v4. With the default DB_PATH the sandbox uses flow.sqlite and the unconfigured demo uses demo.sqlite. Copy any matching -wal and -shm files with the database while it is stopped. Keep DATA_SECRET unchanged. For a custom DB_PATH use a separate backup of that database and verify the path before launch. Never run two copies against the same tenant.

Use npm start, keep it open and visit http://127.0.0.1:3000. Always use the same host. Sign in as desk with only the value of OPS_PASSWORD in the active environment. If you see a browser-native credential prompt, check the port and close stale v3 tabs. The new form is part of the page and never uses Basic authentication. Under local development use HTTP on loopback. Under NODE_ENV=production use an HTTPS host. The reverse proxy must preserve Host and cookies.

A visible inbox tab refreshes every 2.5 seconds. Signing out revokes the current session. Password changes invalidate older sessions after restart. No server secret belongs in the browser. Customer chat links are separate confidential URLs. The six-case demo allows one-click entry when OPS_PASSWORD is absent. To try the form without importing from the TMS set a local OPS_PASSWORD and leave TMS_KEY blank.

## Quick demo

Node 24 and SQLite. Run npm ci and npm start. Visit http://127.0.0.1:3000 with no demo credentials. On phones select a queue item first. Choose 4821 and Open customer chat. Controls can reset the demo with or without response loss, pause automation or advance the demo clock by one reminder interval. A reset affects all demo users. Use a separate private database for each review. No actual WhatsApp, payments or voice.

The demo database is created automatically on first run. npm run seed is optional. No .env file is required for demo use.

The demo clock begins on Wednesday 23 December 2026 at 09:30 IST. Times are frozen between manual advances. The pilot assumes morning 09–12, afternoon 12–17 and evening 17–20 IST. Only named slots are sent to Dellivery. The reference does not guarantee those hours. Confirm the windows before real operations. A new sandbox configuration always uses the wall clock.

See docs/verification.md for v4 gates, docs/screenshots/ for the tested demo UI, and docs/walkthrough.md for rehearsal. The extracted v4 archive passed clean installation, build/typecheck, lint, 19 automated tests, responsive end-to-end browser checks, all five fresh-sandbox write-back checks and the live sandbox browser flow. Live Gemini and hosting remain unverified.

## Connect the sandbox

Copy .env.example to .env. Generate an independent long random OPS_PASSWORD and DATA_SECRET (at least 32 characters, e.g. openssl rand -hex 32 each). Keep the secret for the lifetime of the database. Desk login is **desk** with that password. Never publish .env. [Official TMS reference](https://d2fx6o52qv8n2b.cloudfront.net/). Request a fresh sandbox key via POST /v1/sandbox/tenants with JSON {"name":"RescueFlow pilot"} on that host. Put only that test key in TMS_KEY, restart, and watch the page import. Empty TMS_KEY selects simulation for the desk. The evaluator always requires its own real key.

ENABLE_EVAL=true enables these endpoints. Keep disabled outside judging. The conversation UUID is a confidential bearer capability. An evaluator tenant is visible to the desk only when its key equals TMS_KEY.

    POST /api/eval/conversations
    {"awb":"<sandbox AWB>","tms_api_key":"<sandbox key>"}
    → {"conversation_id":"<uuid>","messages":[{"text":"..."}]}

    POST /api/eval/conversations/<uuid>/messages
    {"text":"tomorrow morning"}
    → {"messages":[{"text":"..."}]}

Use Content-Type application/json. Send a separate affirmative reply after read-back. STOP returns an empty messages array on success. Allow for TMS latency. A 503 means no verified success can be reported. Inspect the timeline before acting. GET /health checks liveness. GET /ready reports storage, sync, provider counters and mode. A failed feed sync returns 503 until the next successful poll.

BRAND sets the desk name. Set PILOT_COST_INR to the total spend for the loaded cohort to show cost per verified recovery action. Actual delivered rescue cost needs final delivery outcomes. Visible chat refreshes every 2.5 seconds. The one reminder defaults to 15 minutes of silence with desk handoff after another 15 minutes. The worker checks every 30 seconds.

## AI and scope

A local character-trigram nearest-example classifier plus a multilingual state machine works without accounts. English, Hinglish, Hindi and Tamil templates cover delivery slots, refusal, corrected addresses and prepaid. The explicit confirmation parser is intentionally narrow. Use commas for address components and retain the shipment city. An optional Gemini classifier is disabled by default. Only after approval and checking billing, configure GEMINI_API_KEY and GEMINI_MODEL for a supported [Interactions structured output model](https://ai.google.dev/gemini-api/docs/structured-output). Only fixed feature names are sent. No model can emit user-facing promises or approve a write. A local HTTP stand-in verified the Gemini request and response contract. Live account access remains unverified.

The web chat simulates the channel. No WhatsApp, voice, refunds, real payments, delivery tracking after a recovery action or multi-user account management. No production SLA claim. The service uses one conversation per tenant and AWB for this pilot. A subsequent independent NDR for a previously resolved AWB needs a new episode design. Contacts count opening messages created, not customer receipts. The rescue percentage counts verified recovery actions divided by all cases, excluding RTO and STOP from the numerator. Resolved counts verified outcomes including STOP. Median minutes run from attempted_at to verification. Historical attempts are included. See [discovery](docs/discovery.md) for the intended four-week measures.

## Verification

    npm run build
    npm run lint
    npm test
    npx playwright install --with-deps chromium
    npm run e2e
    node tests/sandbox.mjs --fresh
    node tests/live-browser.mjs --fresh
    npm run evaluate -- /absolute/path/to/sample_conversations.jsonl

The build typechecks backend JavaScript and checks browser syntax. There is no bundler. Lint checks Prettier formatting. E2E uses a disposable in-memory server and regenerates mobile and desk captures under evidence/. CHROMIUM can point at an installed executable. The two --fresh checks create separate sandbox tenants and change only those test records. They are not part of CI. Download the [pilot pack](https://d2ufls9ug2ki79.cloudfront.net/uploaded/1797841775583-dellivery_pack_v1.1.zip) outside the repository. See [evidence](docs/verification.md) and [study guide](docs/walkthrough.md).

## Container and deploy

    docker build -t rescueflow .
    docker volume create rescue-data
    docker run --rm -p 127.0.0.1:3000:3000 --env-file .env -e HOST=0.0.0.0 -e DB_PATH=/data/flow.sqlite -v rescue-data:/data rescueflow

The Docker image requires OPS_PASSWORD, DATA_SECRET and a fresh TMS_KEY. Use npm start for simulation. On an approved host use a single always-on Node 24 process or Docker instance, writable persistent volume at /data owned by the node user, HOST=0.0.0.0, NODE_ENV=production, DB_PATH=/data/flow.sqlite, managed secrets and a TLS reverse proxy. Disable request body, chat path and credential logging. Enforce edge request limits, long upstream timeouts, and restrict evaluator access to the agreed window. Verify /ready, desk login, a fresh sandbox flow and persistence after restart. Monitor availability through January 31. An ephemeral serverless filesystem loses state. Docker, hosting and CI execution are unverified.

## Handoff and AI assistance

Copy the unzipped project including .github, .gitignore and .env.example into your own empty repository. Inspect git status and the staged diff for credentials, local databases, archives and pilot data before committing. No remote is configured by this project.

Codex generated the implementation, tests, supporting documentation and screenshots, read the supplied discovery draft, inspected the pilot and tested the sandbox. Sample labels and phrases informed the classifier and policies. In release 2 Codex added a mock HTTP provider, independent adversarial tests, field-level scoring, fixes to address parsing and review handling, and fresh-tenant browser verification. In release 4 Codex implemented the form and session lifecycle, redrew the login illustration, rebuilt the desk and chat layouts, added a single retry for Gemini 503s and updated tests. See the v4 verification log for limits. In release 3 Codex added versioned confirmations, tested stale and duplicate messages, redesigned the desk and mobile chat, and fixed a duplicate DOM identifier found in a real browser run. Abid should personally review, modify and explain the code and accurately disclose this assistance. No personal walkthrough or submission was performed.
