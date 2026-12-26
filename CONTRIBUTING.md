# Contributing to the Phase 2 pilot

[Project home](README.md) · [Architecture](ARCHITECTURE.md) · [Documentation index](docs/README.md)

Branch from `main` and target it when opening a pull request. Pushes to `main` trigger the connected Vercel project. Follow the [quick start](README.md#run-the-pilot) to install both workspaces. Use synthetic data in all tests, screenshots and issue reports.

## Choose the scope of a change

| Change | Update together |
| --- | --- |
| API request or response | FastAPI handlers and schemas, applicable [TypeScript types](packages/contracts/index.ts), authorization tests and generated reference |
| Stored data | [ORM models](apps/api/rescue/store.py), a new Alembic migration and the generated table inventory |
| Conversation behavior | [Decision engine](apps/api/rescue/engine.py), customer copy, four locale paths, policy checks and worker tests |
| UI or interaction | Shared components and tokens, visible focus, reduced motion, both color schemes and a browser journey |
| Runtime configuration | API configuration guide, relevant Compose settings and deployment checks. Use blank placeholders for secrets. |

## Run checks

Run these from the repository root after `bash scripts/install.sh`. For targeted checks, use

```bash
(cd apps/api && .venv/bin/ruff check rescue tests && .venv/bin/pytest -q)
pnpm typecheck
apps/api/.venv/bin/python scripts/docs.py --check
```

Stop any local Next server using the same checkout before the production build. The verification script builds with a test API on port 8111, serves the web UI on 3111, migrates disposable SQLite databases and runs browser journeys. The Chromium run checks the deployment probes and signs in with a temporary password before switching to demo mode. Credentials and one-use links stay out of test traces. Rebuild with `pnpm build` before using the resulting production server with a different API origin.

```bash
# Linux with Chromium at /usr/bin/chromium
bash scripts/verify.sh

# Or install the Playwright browsers, then select a project
apps/web/node_modules/.bin/playwright install chromium firefox webkit
CHROMIUM_PATH=bundled bash scripts/verify.sh
BROWSER=firefox bash scripts/verify.sh
BROWSER=webkit bash scripts/verify.sh
```

For an **already running isolated demo** on port 3000, run one browser file without rebuilding.

```bash
cd apps/web
node_modules/.bin/playwright test tests/chat.spec.ts --project=chromium
```

Set `BASE_URL` for a different demo origin. Use `AXE=1` with the workspace matrix for desktop accessibility scans and `CAPTURES` with an absolute path for screenshots. The browser tests create cases and edit policies. Keep traces private. For the PostgreSQL, Redis and separate worker smoke test, see [deployment](docs/DEPLOYMENT.md).

## Update the docs

The generator reads the Next and React manifest, uv lockfile, FastAPI OpenAPI schema, recovery vocabulary, SQLAlchemy tables and Alembic head. It uses in-memory SQLite configuration and never starts a server. It rewrites only the marked summary in the README and the complete [reference](docs/REFERENCE.md).

```bash
apps/api/.venv/bin/python scripts/docs.py
apps/api/.venv/bin/python scripts/docs.py --check
git diff -- README.md docs/REFERENCE.md
```

If a handler changes, review `ACCESS` in [scripts/docs.py](scripts/docs.py) against the actual authorization checks. The reference cannot infer access rules from OpenAPI. Check mode reports drift and broken local paths without modifying the working tree.

When capturing a new UI, use the [matrix index](docs/quality/COMPONENT_VERIFICATION.md#reproduce-the-checks). Update both themes under `docs/screens/` from the same synthetic run. The desk uses index 0, the customer view uses 4, and the operator handoff uses 9.

## Before review

Describe the user-visible change, the tests run, failure paths and any unverified integrations. Include migration and rollback notes when storage changes. Review staged files for local databases, credentials, browser traces and identifiable data. See [security reporting](SECURITY.md) for sensitive findings.
