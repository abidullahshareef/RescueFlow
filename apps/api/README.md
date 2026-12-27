# RescueFlow API

This pilot runs as a FastAPI service with a durable SQL worker. Carrier effects in the demo are **simulated**. Use only synthetic data. No live TMS connector, production identity provider or outbound notification service has been verified.

For a [free personal deployment](../../docs/DEPLOYMENT.md#1-free-hosting-for-a-personal-pilot), use `python -m rescue.hosted` with private-mode settings and a direct TLS PostgreSQL connection. The process runs Alembic and provisions the first account without a shell. The Docker image runs on the provider's `PORT`.

## Local startup

From `apps/api` with Python 3.12 or 3.13 and uv, run

```sh
uv sync --frozen
export RESCUE_DEMO=true
uv run alembic upgrade head
uv run uvicorn rescue.main:app --host 127.0.0.1 --port 8100 --no-access-log
```

The Next app proxies the API at the same origin. Check `/health/ready` after startup. Demo SQLite stores synthetic cases in `rescue.db` and generates a local `rescue.key` with owner-only permissions. Preserve the pair together between runs. Never commit either file. The first start inserts 1,900 synthetic cases in one transaction. These are generated examples, separate from the unavailable pilot dataset. The time window moves forward while records retain their original timestamps.

A local test case is `DLV82740274`. Use the case's customer link, choose Reschedule, then select a date and slot. Review the proposal and confirm. The conversation enters ACTION_PENDING until a separate transaction verifies the local demo carrier's effect. The queue updates over a cookie-authenticated SSE invalidation stream at `/api/v1/events`. The customer view refreshes independently of the staff dashboard. The worker is embedded by default. For a separate process set `RESCUE_WORKER=external` on the API and run `uv run python -m rescue.worker` with the same storage and secret settings.

## Environment

| Variable | Use |
| --- | --- |
| RESCUE_DEMO | Defaults to false. Set true only on an isolated test instance. Anyone with access can select any demo role. Opaque demo conversation URLs grant read and write access. |
| DATABASE_URL | Defaults to a SQLite file in the working directory. For PostgreSQL use a `postgresql+psycopg://` connection URL supplied by the deployment. |
| RESCUE_SECRET | High-entropy secret of at least 32 characters. Required except for SQLite demo. Changing this without a data migration makes encrypted fields unreadable. |
| RESCUE_TENANT | One trusted deployment scope. Defaults to default. Demo and live identifiers use separate prefixes. Use a separate database per customer or environment. |
| RESCUE_ORIGIN | Exact public web origin including scheme and port. Required for browser mutations outside demo. Serve private mode over HTTPS for Secure cookies. |
| RESCUE_WORKER | Default embedded polling, `external` for a separate worker, or `on_demand` to process pending work at startup and after successful requests. Use the last option only when delayed reminders are acceptable. |
| RESCUE_ADMIN_EMAIL and RESCUE_ADMIN_PASSWORD | Only for the first start of `rescue.hosted` on an empty tenant. Remove both after sign-in. Keep the permanent encryption secret. |
| REDIS_URL | Optional shared rate counters. Without it, rate counters are per process. Use a trusted proxy enforcing additional user and IP limits. |
| ENABLE_EVAL | Off by default. Explicitly true on an isolated private deployment exposes the two evaluation schemas. Calls fail closed with 503 until the external adapter is verified. |

See [engine configuration](ENGINE.md) for optional interpretation settings. Keep model credentials server-side and disable the model by default until a provider is approved.

## Private access and normalized ingestion

With demo disabled, apply migrations and run `uv run python -m rescue.bootstrap email@example.org "Operator Name" admin --brand "Pilot"`. Enter the password at the hidden prompt. Other roles are operator and viewer. Initial private brands have no enabled actions. Only an administrator can change policy. Staff password hashes use Argon2. The browser holds a random HttpOnly token. The database stores its digest with 30-minute idle and eight-hour absolute limits. Secrets are never accepted in URL parameters.

An admin can submit a validated internal event to `POST /api/v1/events/ndr` after authentication. Example JSON for synthetic testing follows.

```json
{"source_id":"example-01","awb":"TEST0001","brand":"Orbit","reason":"Customer unreachable","language":"English","priority":"normal","payment":"COD"}
```

A unique source ID protects replay. A second failure for one AWB requires manual reconciliation in this pilot. A successful intake commits a case, greeting, timeline and eligible reminder together. The response contains a conversation ID. In private mode an independently trusted, identity-verifying service must call `rescue.intake.issue` under a write session, then deliver the one-use token via an approved channel. No public issuer is exposed. The token expires after fifteen minutes. `POST /api/v1/customer/session` exchanges it for a conversation-specific cookie valid for thirty minutes.

## Reliability, checks and limits

- Run `uv run pytest -q`, `uv run ruff check rescue tests` and `uv run alembic check` after migration. HTTP tests use fresh isolated SQLite databases. Engine tests use synthetic conversations and controlled model responses.
- One tenant write lock serializes short business transactions. PostgreSQL uses a row lock and SQLite uses BEGIN IMMEDIATE. The operation record also serves as the outbox. A 45-second lease and generation token fence stale completions. The demo carrier uses one unique operation ID per effect and an independent commit. After a lost reply the worker reads back the effect. Missing or contradictory evidence blocks replay and enters review.
- The pilot combines shipment, initial failure and conversation in a single case aggregate. It uses offset pagination, recent audit and operation lists and snapshot refetch on stream invalidation. Contact suppression is scoped to the case. The design documents describe further work for cross-case suppression, verified identity, database-level tenant enforcement, retention and lifecycle controls. Single-action receipts close the case.
- Private integration still requires verification of the TMS schema, authentication, pagination, event identity, PIN serviceability, quotas, idempotency and reconciliation. No provider request is made until that work is done. External operations fail visibly, and no success receipt is synthesized. Private deployment also requires approved infrastructure, session invitation delivery, privacy review, redaction of unstructured operator transcripts and operational monitoring. Do not accept real customer data in this build.
