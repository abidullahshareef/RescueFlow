# Pilot deployment and release checklist

## What runs

The [Compose stack](../compose.yaml) starts PostgreSQL 17, Redis 7.4, a one-shot Alembic migrator, FastAPI, a separate SQL worker and a Next.js production server. PostgreSQL stores the operation ledger and lease state. Redis shares rate counters. The browser uses same-origin API calls. Only the web port is published and it binds to loopback. Next rewrites are compiled into the web build, so rebuild when changing the internal API origin. Commit the source, migrations and both lockfiles together.

With Docker Compose v2, BuildKit, Bash, Python 3, OpenSSL and curl installed, verify a disposable synthetic stack with automatically generated credentials. Run `bash scripts/check-compose.sh` from the repository root. It uses port 3300 by default, checks the migrated schema, worker heartbeat, streamed event and seeded queue through the web proxy, and tears down its unique project and volume on exit. Use `CHECK_PORT` for a different loopback port.

For a network with a managed TLS proxy that uses a custom certificate authority, supply the public trust bundle during package installation. For example, run

```sh
BUILD_CA_FILE=/etc/ssl/certs/ca-certificates.crt bash scripts/check-compose.sh
```

The [optional Compose override](../compose.build-ca.yaml) uses a BuildKit secret mount for the dependency steps. It keeps TLS verification enabled and leaves the trust bundle out of the runtime images.

## Private staging

1. Use a fresh project and database for each tenant and environment. Keep `RESCUE_DEMO=false`. Provision two independent random hex values of at least 32 bytes for `POSTGRES_PASSWORD` and `RESCUE_SECRET` in the environment. Set the exact HTTPS web origin in `RESCUE_ORIGIN`. See [.env.example](../.env.example). Keep the encryption secret and database backups together under restricted access. Rotation requires an explicit re-encryption plan.
2. Put the loopback web port behind TLS. Forward the original Host and Origin. Do not log AWBs, links, query strings, cookies, request bodies or provider keys. Disable proxy buffering and transformations for `/api/v1/events` and permit long-lived connections. Enforce body limits, trusted forwarding headers and per-client rate limits at the edge.
3. Validate with `docker compose config --quiet`. Build with `docker compose build api web` and start with `docker compose up --no-build -d --wait`. For a custom build CA, add `-f compose.yaml -f compose.build-ca.yaml` after `docker compose` for the build and set `BUILD_CA_FILE`.
4. Run `docker compose exec api python -m rescue.bootstrap admin@example.org "Pilot admin" admin --brand Pilot` once. Enter a new password at the prompt. Add operator and viewer accounts separately. Brand actions begin disabled. No demo logins are available in private mode.
5. Check `/health/live` and `/health/ready` from inside the API network, then verify the worker heartbeat in Agents. Test sign-in over HTTPS, programmatic viewer denial, a synthetic case, operator handoff, opt-out and audit history before evaluating any carrier workflow. Check marker age and failure counts. A worker heartbeat alone cannot establish carrier health.
6. For rollback, pause intake and dispatch, preserve in-flight identifiers and capture a backup. Use the previous known-good image with a compatible schema. Restore onto a separate database if required. Reconcile uncertain effects before resuming. Never automatically replay a carrier write after a restore.

## External gates

| Area | Still required before live traffic |
|---|---|
| Pilot evidence | Supply the v1.1 ZIP or grant authorized access. Validate the taxonomy, language variants, delivery slots, KPIs and representative failures against actual events. Keep raw data outside Git and synthetic demos. |
| Carrier | Obtain the documented sandbox contract and a test credential through secure settings. Verify authentication, pagination, event identity, PIN coverage, idempotency, response semantics and readback. Implement the verified mapper and connect intake, evaluation and the worker. Rehearse lost replies and out-of-order events before enabling any live write. |
| Evaluation | The two isolated schemas in `apps/api/rescue/integration.py` are hidden by default. When explicitly enabled outside demo they return 503 until the adapter exists. No external rescue score is available. |
| Customer contact | Connect verified identity and delivery of one-use private links. Obtain messaging provider approval and consent. Add cross-case suppression, transcript redaction and retention controls. No outbound WhatsApp, SMS or email is connected. |
| Intelligence | Choose an approved model and secure credentials only if model-assisted interpretation is needed. Validate the limited cue protocol, native-language quality and escalation thresholds on held-out cases. Confirm the return and payment policies with the responsible team. |
| Infrastructure | Confirm TLS, secrets manager, monitoring, backup restore, tenancy isolation, alerting, redacted logs, load limits and incident ownership. The pilot serializes writes per tenant and supports a single failure per AWB. Resolve repeat failures manually. Complete multi-event handling before broad rollout. |
| Browser release | Run the Firefox and WebKit suites, real-device touch and keyboard checks, assistive-technology review, slow/offline and performance traces. See the [component ledger](quality/COMPONENT_VERIFICATION.md). |
