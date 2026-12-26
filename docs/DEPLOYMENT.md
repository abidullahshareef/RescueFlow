# Pilot deployment and release checklist

## What runs

The [Compose stack](../compose.yaml) starts PostgreSQL 17, Redis 7.4, a one-shot Alembic migrator, FastAPI, a separate SQL worker and a Next.js production server. PostgreSQL stores the operation ledger and lease state. Redis shares rate counters. The browser uses same-origin API calls. Only the web port is published and it binds to loopback. Next rewrites are compiled into the web build, so rebuild when changing the internal API origin. Commit the source, migrations and both lockfiles together.

With Docker Compose v2, BuildKit, Bash, Python 3, OpenSSL and curl installed, verify a disposable synthetic stack with automatically generated credentials. Run `bash scripts/check-compose.sh` from the repository root. It uses port 3300 by default, checks the migrated schema, worker heartbeat, streamed event and seeded queue through the web proxy, and tears down its unique project and volume on exit. Use `CHECK_PORT` for a different loopback port.

For a network with a managed TLS proxy that uses a custom certificate authority, supply the public trust bundle during package installation. For example, run

```sh
BUILD_CA_FILE=/etc/ssl/certs/ca-certificates.crt bash scripts/check-compose.sh
```

The [optional Compose override](../compose.build-ca.yaml) uses a BuildKit secret mount for the dependency steps. It keeps TLS verification enabled and leaves the trust bundle out of the runtime images.

## Vercel and a hosted API

The [Vercel project](https://vercel.com/mas-5067/rescueflow) builds the web app. Its GitHub status is separate from the GitHub Actions test matrix. A failed Vercel build leaves the last successful version on the production domain. The web build cannot start the persistent API, run migrations or create a staff password.

### 1. Bring up the API first

If a service already exists, confirm it runs the current [API image](../apps/api/Dockerfile) and use its HTTPS origin. A new private pilot can use the optional [Render Blueprint](../render.yaml). In Render, create a Blueprint from this repository and review the **paid** web and database plans before applying. The file uses a single always-on API, an embedded worker, PostgreSQL 17, a generated encryption secret and an Alembic pre-deploy step. Keep the generated secret for database restores. Do not enable public demo mode.

For another host, build from the repository root with `apps/api/Dockerfile`, expose port 8100 via HTTPS and use the same environment values as the blueprint. Set `DATABASE_URL` to persistent PostgreSQL, `RESCUE_SECRET` to a long random secret and `RESCUE_ORIGIN` to the exact public **web** origin. Run `alembic upgrade head` before startup. Use shared Redis rate limits and trusted client IP forwarding before scaling beyond one instance. The single-instance blueprint uses process-local rate counters.

Check `/health/ready` on the API host for HTTP 200 with `{"status":"ready","demo":false}`. From the service shell, create the first account once. Substitute the admin's work email, name and brand. The command prompts for a password.

```bash
python -m rescue.bootstrap admin@example.org "Pilot admin" admin --brand Pilot
```

### 2. Configure the existing Vercel project

| Project setting | Value |
|---|---|
| Git repository and production branch | `abidullahshareef/RescueFlow` · `main` |
| Root Directory | Repository root (leave the directory field empty) |
| Framework and Node.js | Services · Node.js 24 |
| Install and output | Leave dashboard overrides off. The repository pins pnpm for the workspace install and uses the Next.js output defaults. |
| Build and routing | [Root vercel.json](../vercel.json) declares the Next.js service at `apps/web` and routes all paths to it. The build checks the private backend first. |
| Production environment | `API_ORIGIN` is the HTTPS origin of the API without a path, credentials or `/api` suffix. Set `RESCUE_WEB_ORIGIN` only to override the default `https://rescueflow-theta.vercel.app` for the probe. |
| System variables | Expose Vercel's system environment variables for the Git revision header. Keep database credentials and encryption keys on the API service only. |

Redeploy the latest `main` commit after changing settings. Subsequent pushes trigger Vercel through its Git integration. The optional Render service is configured to follow `main` after checks pass. For the initial setup, deploy the API before the web build. For API contract changes, deploy backward-compatible endpoints before switching clients. Give previews a separate database and API with matching web origin. Never grant arbitrary preview domains production write access.

#### Diagnosing a failed build

- `MISSING_SERVICES` means the Services preset did not find a service declaration at the configured root. Check that Vercel cloned the latest `main` revision. A redeployment of a previous commit uses its previous files. The [Render blueprint](../render.yaml) configures the separate API host. Vercel only reads its own configuration.
- For an existing project that deliberately uses `apps/web` as its Root Directory, choose the Next.js preset and enable files outside the root. This uses [the web-only configuration](../apps/web/vercel.json). Keep the Services preset paired with the repository root.
- An `API_ORIGIN` error means the web build needs the address of a running FastAPI service. Creating a blueprint file in Git does not provision a service. If the initial API deployment is waiting on web checks, deploy the API manually once, confirm readiness, then redeploy the current web commit.
- A preview needs its own API and matching `RESCUE_WEB_ORIGIN` and `RESCUE_ORIGIN`. Use a stable preview domain. Keep production credentials scoped to production.

### 3. Verify a release

After Vercel reports a successful `main` commit status, the [release workflow](../.github/workflows/production.yml) compares the public site with the latest Git revision and runs the API probes. It skips superseded commits. The workflow can also be run manually from GitHub Actions on `main`.

From a checkout of the exact commit being promoted, run this with Node.js 24.

```bash
node apps/web/check-deployment.mjs "$(git rev-parse HEAD)"
```

The [probe](../apps/web/check-deployment.mjs) checks the deployed dashboard revision, private configuration, cache policy and anonymous denial on protected endpoints. It posts an empty JSON object to login to check the origin without submitting credentials or creating a session. A 422 response is expected. A 403 points to an origin mismatch. A 502 or 504 suggests the web proxy cannot reach the API. The pre-build check runs against the API directly and includes storage readiness. A passing probe still needs an authenticated acceptance run.

Sign in with the bootstrapped account, check the Agents heartbeat, and use an isolated staging tenant for a fictional case. Confirm that the case appears in the inbox without a reload. Verify that contact increments only after a customer response, operator takeover pauses automation, and signing out removes access. Use `bash scripts/verify.sh` for the repeatable two-session test on disposable local data. Real customer links and carrier writes remain subject to the [external gates](#external-gates).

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
| Browser release | Check the latest three-browser CI result. Run real-device touch and keyboard checks, assistive-technology review, slow/offline and performance traces. See the [component ledger](quality/COMPONENT_VERIFICATION.md). |
