# RescueFlow · Delivery recovery

RescueFlow is a working Phase 2 pilot for handling failed deliveries. A Next.js staff workspace and customer chat share one FastAPI service, database and decision engine. The local sandbox has 1,900 synthetic cases, six brands, four language options and simulated carrier effects. **Keep it isolated and use fictional data only.** Anyone with demo access can become an admin.

[Verification ledger](docs/quality/COMPONENT_VERIFICATION.md) · [Running screens](docs/quality/Browser-review.pdf) · [API and roles](apps/api/README.md) · [Decision engine](apps/api/ENGINE.md) · [Deployment](docs/DEPLOYMENT.md)

## Start a local demo

Use Node 24, pnpm 11.25.0, uv, Python 3.12, Bash and curl. From the project root run

```sh
bash scripts/install.sh
bash scripts/demo.sh
```

The script migrates a persistent SQLite database in `apps/api/demo.db`, starts the API and embedded worker on port 8100, then starts Next on port 3000. Use the workspace preview for port 3000 and open `/dashboard`. Keep the generated `apps/api/rescue.key` with the database. Stop both services with Ctrl+C. Older seeded cases keep their original timestamps. Use the 30-day chart or create a new case if the eight-hour window has emptied.

## Try a recovery

1. In **Shipments**, choose **New case**. Use a unique fictional AWB such as RFTEST001, select Orbit, Customer unreachable and English, then create the case.
2. In the inspector choose **Customer demo**. Select **Reschedule**, pick a date and slot, review the time in IST and confirm. The worker checks a separate simulated carrier ledger before showing a receipt. A scheduled reattempt counts as a rescue. Delivery itself remains unverified.
3. Find the AWB with Ctrl/⌘ K. Inspect the timeline and operation in the staff workspace. Keep a second queue tab open to see changes arrive.
4. Search for **DLV82740193** to see a Hinglish handoff. Open the conversation, take ownership, review the suggested reply and edit before sending. Use **Resume agent** to release control. A customer can stop outreach independently.
5. Use the theme button for Precision Light or Obsidian Dark. Sign out through the account menu to change demo roles. A viewer cannot save policies or claim conversations.

## Engineering checks

Use a fresh checkout with the dependencies installed for `bash scripts/verify.sh`. The script runs Ruff, pytest, TypeScript, the production build, migrations, Playwright and desktop axe checks. It temporarily uses ports 8111 and 3111 and an isolated synthetic database. It rewrites the Next build for that API origin. Rebuild with `pnpm build` before using a different API port. Chromium defaults to `/usr/bin/chromium`. Set `CHROMIUM_PATH=bundled` to use Playwright's installed copy or provide a path. Set `BROWSER=webkit` or `BROWSER=firefox` after installing those engines. CI declares all three projects.

For individual checks use

```sh
(cd apps/api && uv run --frozen ruff check rescue tests && uv run --frozen pytest -q)
pnpm typecheck
pnpm build
bash scripts/check-compose.sh
```

For browser tests against an already running isolated demo, use `AXE=1 apps/web/node_modules/.bin/playwright test --config apps/web/playwright.config.ts --project=chromium` from the root. Set `CAPTURES` to an absolute directory for the PNG matrix. Tests create synthetic cases and edit policies. Never point them at shared production data.

## Limits and inputs

The pilot ZIP and sandbox documentation are still unavailable. The live transport needs verified authorization, wire formats and readback evidence. The evaluation endpoints are disabled by default and fail closed when enabled. Real carrier changes, outbound WhatsApp delivery, verified customer identity and pilot accuracy are outstanding. An optional server-side model can classify ambiguous input. The default local engine uses deterministic rules. See [release gates](docs/DEPLOYMENT.md) before connecting any provider.

## Approved direction and planning references

[Revision 2 boards](docs/design/Design-review-v2.pdf) · [Theme motion study](docs/design/Theme-reveal.mp4) · [Component research](docs/design/COMPONENT_RESEARCH.md) · [Original decisions](ARCHITECTURE.md)

The following Phase 1 plans describe the intended production system. The implementation and verification ledger above record current coverage.


1. [Discovery and outstanding evidence](docs/discovery.md) → [Product requirements, metrics and risk register](docs/product/PRD.md) → [User journeys](docs/product/USER_JOURNEYS.md).
2. [Design system](docs/design/DESIGN_SYSTEM.md) → [Interaction details and reduced motion](docs/design/INTERACTION_SPEC.md) → [Nine-screen frontend](docs/architecture/FRONTEND_SPEC.md).
3. [System architecture](docs/architecture/SYSTEM_ARCHITECTURE.md) → [Backend](docs/architecture/BACKEND_SPEC.md) → [Database](docs/architecture/DATABASE_SCHEMA.md) → [HTTP and evaluation contracts](docs/architecture/API_CONTRACTS.md).
4. [Agent decision rules](docs/ai/AGENT_SPEC.md) → [Conversation paths](docs/ai/CONVERSATION_FLOWS.md) → [Transport integration](docs/integrations/TMS_INTEGRATION.md) → [Security](docs/security/SECURITY.md).
5. [Evaluation](docs/testing/EVALUATION.md) → [Test strategy](docs/testing/TEST_STRATEGY.md) → [Build and deployment plan](docs/IMPLEMENTATION_PLAN.md).

