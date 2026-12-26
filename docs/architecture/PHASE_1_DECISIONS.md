> Phase 1 design record. The [Phase 2 pilot guide](../../README.md) and [deployment checklist](../DEPLOYMENT.md) describe the implemented scope. The pilot combines the shipment, one failure and one conversation into a single record. A repeated failure for the same AWB requires reconciliation. Carrier verification and cross-case contact suppression are release gates.

# Architecture decisions · Phase 1

**Decision proposed.** Build a modular FastAPI backend and Next.js frontend in a single repository. Use PostgreSQL as the authority for consent, assignments, event identity, outcomes and work. A supervised worker executes versioned jobs. Redis limits calls across replicas. A model can propose an interpretation but never issue a TMS action. See the [system diagram and recovery sequence](../architecture/SYSTEM_ARCHITECTURE.md).

## Five invariants

1. One verified source event opens at most one conversation. An AWB may have several distinct failures.
2. On explicit withdrawal local suppression is immediate. Provider synchronization is independent. A human claim fences automation and does not override consent.
3. The authorized outcome, immutable operation and dispatch intent commit together. Retry the same logical action with the same key. An uncertain result triggers evidence gathering before any replay.
4. Customer receipts, metrics and timelines use committed facts. A confirmed reattempt and a completed delivery are separate events.
5. Customer, staff and evaluator access are distinct. Tenant identity comes from trusted credentials. Never expose a provider key or raw customer data to the model, logs or analytics.

## Compatibility evidence

These versions are candidate snapshots, not release pins. No app packages, runtime services or lockfiles have been initialized in the repository. Checks used isolated scratch space. The reference sites for Next.js, FastAPI and Motion were inaccessible from the cloud proxy. Recheck current official setup instructions and advisories before installation.

| Area | Evidence and remaining check |
|---|---|
| Web | Node 24.22.3 meets the registry engine floor of Next.js 16.5.3 (≥20.9). React and React DOM 19.3.1 meet Next and Motion 15.0.3 peer ranges. npm metadata dry-run resolved these with TypeScript 7.1.2 and Tailwind CSS 4.3.5. Verify production compile, hydration, Tailwind integration and strict type checks under pinned pnpm. |
| UI | Same dry-run resolved Radix UI 1.9.1, Lucide React 1.96.0, TanStack Query 5.108.9, Table 9.3.8, ECharts 6.1.0, React Hook Form 7.94.0 and Zod 4.6.7. Own only needed shadcn/ui components. Check generated components against chosen primitives. Check Table major-version APIs before writing adapters. |
| API | uv 0.13.9 resolved Python 3.12 constraints for FastAPI 0.168.4, Pydantic 2.14.4, SQLAlchemy 2.0.59, Alembic 1.20.1, HTTPX 0.29.0, psycopg 3.3.11 and redis-py 8.2.1. Verify ASGI server, migrations, HTTP client behavior and integration tests before pinning. |
| Persistence | Target supported PostgreSQL 17 and Redis 7.4 service families pending hosting review. Verify RLS, SKIP LOCKED, backups, quota scripts, TLS and client failover against exact service images. No extra broker in the pilot. |
| Delivery | Docker Compose locally, GitHub Actions, managed TLS gateway, independent web/API/worker images, OpenTelemetry and sanitized logs. Require an always-on worker and streaming support. Select deployment and identity providers with client approval. |

The [revised component review](../design/COMPONENT_RESEARCH.md) proposes CSS, View Transitions and WAAPI. Defer Motion and GSAP unless a verified need emerges. Earlier dependency checks remain historical. Exclude Lenis, Three.js and continuous ornamental effects from the operational bundle. Recheck [Next.js](https://nextjs.org/docs/app/getting-started/installation), [Motion](https://motion.dev/docs/react), [FastAPI](https://fastapi.tiangolo.com/) and [SQLAlchemy](https://docs.sqlalchemy.org/en/20/) when access is available. Registry metadata resolution cannot establish runtime interoperability.

## Proposed configuration inventory

Phase 2 should add an .env.example with blank secret placeholders and safe flags. Split secrets per process and load real values at runtime through managed bindings. Proposed names include DATABASE_URL, REDIS_URL, OIDC_ISSUER, OIDC_CLIENT_ID, OIDC_CLIENT_SECRET, SESSION_KEY_REF, DATA_KEY_REF, DIGEST_KEY_REF, TMS_BASE_URL, TMS_KEY_REF, MODEL_PROVIDER, MODEL_KEY_REF, PUBLIC_ORIGIN and OTEL_EXPORTER_OTLP_ENDPOINT. Default ENABLE_EVAL, WEBHOOK_ENABLED and DISPATCH_ENABLED to false. Never place secret values in public frontend variables. Evaluator keys arrive only through the exact [request contract](../architecture/API_CONTRACTS.md).

## Repository plan

The [implementation plan](../IMPLEMENTATION_PLAN.md) reserves apps/web, apps/api, packages/contracts, infra and scripts. Use pnpm and uv frozen installs with reviewed lockfiles. Generate client types from the reviewed service contract. The [documentation index](../../README.md) links each owner’s detailed decisions.
