# Implementation and review gates

## Design gate

Both themes are required for every shared component. Follow the [research and approval workflow](design/COMPONENT_RESEARCH.md) before installation and record each implementation result in the [component ledger](quality/COMPONENT_VERIFICATION.md). The revision adds verification obligations to the proposed schedule. Treat the five days as a planning constraint, never as evidence that the quality bar has been met.

## Documentation sequence

First inventory the source material, record gaps and define success. Then agree customer journeys, screen states, motion and operational decisions. Trace each requirement to an API, database invariant, agent rule and test. Update the discovery report and the affected sections after reviewing the original evidence. Freeze versioned contracts only after the sandbox and pilot agree or a client decision resolves the discrepancy. Document owner, decision and evidence for every exception.

## Ownership

| Workstream | Phase 1 assignment | Next deliverable after approval |
|---|---|---|
| Product and design lead | Discovery, UX, visual and motion studies, contracts, security, integration review | Shared shell and tokens, accessible screens and end-to-end acceptance |
| Data and delivery sub-agent | Schema, worker, ingestion and TMS recovery | Migrations, real adapter and failure-injection evidence |
| Conversation sub-agent | Multilingual state machine and decisions | Validated model adapter and consent-aware policies |
| Quality sub-agent | Replay protocol, browser matrix and safety gates | Isolated fixtures, repeatable reports and regression suite |

The API contract and transition table govern handoffs. Changes to either require a matching fixture and review of the other documents. A deployment owner must be named before the final release.

## Prerequisites

- **Evidence.** Review the client brief, kickoff transcript, all provided events and conversations. Verify sandbox enrollment, authentication, action schemas, write limits, date rules, replay safety and status evidence. Create a disposable tenant only by documented procedure. Do not send customer data to the sandbox.
- **Business.** Confirm contact consent, invitation channel, role access, eligibility, reminder window, return authority, languages, cutoffs and privacy policy. Default to restricted behavior until answered.
- **Resources.** Later provide approved secret storage, an inference provider with data terms and budget, OIDC, a test customer verification channel, hosting region, database, Redis and an evaluator ingress policy. Use environment settings or a secret manager. No real credentials belong in this plan.
- **Approval.** Review the proposal and record any scope change. Phase 1 stops here until approved.

## Five-day pilot after approval

This is a sequencing proposal for a narrow sandbox pilot. Unmet release gates extend the schedule. Do not trade away safety or represent a partial pilot as production-ready.

| Day / phase | Build order | Exit check |
|---|---|---|
| 1 · Phase 2 | Scaffold apps/web, apps/api, packages/contracts, infra/docker, infra/deployment and scripts. Add pnpm workspace, uv project, lockfiles, .env.example, Compose, CI, typography and tokens. | Frozen install on clean Linux, build, lint, type checks, migration smoke and accessible shell |
| 2 · Phase 3 | Identity, tenant scope, verified read integration, intake, timeline, leases, quota, command receipts, write reconciliation, tracing | Poll plus webhook deduplication and lost-response recovery in isolated fixtures. Verify approved sandbox reads |
| 3 · Phase 4 | Safety-first vertical slice through unreachable → slot → confirmation → reattempt. Then address, refusal, denial, prepaid, opt-out, reminders, human ownership and exact eval routes | Every enabled action has positive and negative tests, multilingual samples and actual sandbox evidence. Unverified actions stay disabled |
| 4 · Phase 5 | Customer chat, queue, detail and takeover first. Then overview, monitor, analytics, policy editor, audit and interaction polish | No-dashboard recovery, cross-device refresh, keyboard and mobile journeys. Check every review state and owner conflict |
| 5 · Phases 6–7 | Replay all supplied samples, fault injection, abuse, budget and visual checks. Prepare a release candidate only if gates pass | Redacted scorecard, verified deployment, restore/rollback drill and acknowledged remaining risk |

## Release runbook

1. Build immutable web, API and worker images from lockfiles. Validate dependency provenance, approved origins, TLS and deployment-scoped secret injection. Bind internal services privately. Deny application startup with mixed production and evaluation settings.
2. Back up and restore into isolation. Deploy backward-compatible migrations. Start workers paused for dispatch, check leases, quota and provider identity. Deploy API and web behind HTTPS. Check readiness, worker heartbeat and a read-only TMS request.
3. Enable a disposable sandbox tenant. In a fresh browser verify the authorized customer link, default staff denial, role-based login, a multilingual correction, ownership race and STOP. Verify one effect and one trace after a deliberately lost reply in a fault fixture. Verify persistence across restart and both evaluation endpoints in isolation.
4. Compare all [release tests](testing/TEST_STRATEGY.md) and [evaluation measures](testing/EVALUATION.md) to the [PRD](product/PRD.md). Publish a sanitized report. No public customer traffic without explicit release authorization and on-call coverage.
5. On a security, duplicate or false-confirmation failure pause new dispatch, preserve local opt-out, isolate the tenant, roll back compatible binaries and reconcile pending writes before restoring service. Record corrective evidence and rerun the affected suites.
