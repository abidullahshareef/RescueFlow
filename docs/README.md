# RescueFlow documentation

[Project home](../README.md) · [How a case moves through the system](../ARCHITECTURE.md) · [API and data](REFERENCE.md)

Start with the task you need to complete. The first two sections cover the Phase 2 pilot. The planning archive describes a wider production system.

## Work with the pilot

| I want to… | Read | Try |
| --- | --- | --- |
| Run the application | [Local setup](../README.md#run-the-pilot) | Open the recovery desk, sign out and switch demo roles. |
| Review the experience | [Browser report](quality/Browser-review.pdf) · [Verification ledger](quality/COMPONENT_VERIFICATION.md) | Compare the desktop and phone captures in each theme. |
| Understand a recovery | [Conversation guide](../apps/api/ENGINE.md) | Choose a slot, change it, then check which choice the receipt confirms. |
| Debug a handoff | [Case lifecycle](../ARCHITECTURE.md#case-lifecycle) | Check ownership, version and unresolved operations before resuming the agent. |
| Connect a client | [Generated reference](REFERENCE.md) · [TypeScript response types](../packages/contracts/index.ts) | Compare a staff response with the customer projection. |
| Add a feature | [Contribution guide](../CONTRIBUTING.md) · [Component research](design/COMPONENT_RESEARCH.md) | Run the relevant tests and refresh the generated reference. |
| Prepare a private environment | [API configuration](../apps/api/README.md) · [Deployment](DEPLOYMENT.md) | Verify readiness, login, worker heartbeat and event delivery. |
| Report a security issue | [Security policy](../SECURITY.md) | Use a private report and a synthetic reproduction. |

## Code map

| Path | Ownership |
| --- | --- |
| [apps/web/components](../apps/web/components) | Staff shell, customer chat, operational views, shared controls and data fetching |
| [apps/api/rescue](../apps/api/rescue) | HTTP handlers, access checks, persistence, decisions and dispatch |
| [apps/api/migrations](../apps/api/migrations) | Alembic migration history |
| [packages/contracts](../packages/contracts) | Shared TypeScript data shapes |
| [Backend tests](../apps/api/tests) · [browser tests](../apps/web/tests) | Authorization, recovery rules, integration behavior, visual matrix and accessibility checks |
| [scripts](../scripts) · [GitHub Actions](../.github/workflows/checks.yml) | Installation, demo startup, verification, Compose smoke test and documentation generation |

## Planning archive

These documents preserve product intent and earlier design decisions. Check the [current architecture](../ARCHITECTURE.md), [generated reference](REFERENCE.md) and [release gates](DEPLOYMENT.md#external-gates) before relying on proposed services or contracts.

- **Product** · [Discovery](discovery.md) · [Requirements and metrics](product/PRD.md) · [User journeys](product/USER_JOURNEYS.md)
- **Design** · [Approved boards](design/Design-review-v2.pdf) · [Animation study](design/Theme-reveal.mp4) · [Design tokens](design/DESIGN_SYSTEM.md) · [Interactions](design/INTERACTION_SPEC.md)
- **Engineering** · [Phase 1 decisions](architecture/PHASE_1_DECISIONS.md) · [System plan](architecture/SYSTEM_ARCHITECTURE.md) · [Frontend](architecture/FRONTEND_SPEC.md) · [Backend](architecture/BACKEND_SPEC.md) · [Database](architecture/DATABASE_SCHEMA.md) · [Proposed contracts](architecture/API_CONTRACTS.md)
- **Automation** · [Agent rules](ai/AGENT_SPEC.md) · [Conversation flows](ai/CONVERSATION_FLOWS.md) · [Carrier integration](integrations/TMS_INTEGRATION.md)
- **Release** · [Threat model](security/SECURITY.md) · [Evaluation](testing/EVALUATION.md) · [Test strategy](testing/TEST_STRATEGY.md) · [Implementation plan](IMPLEMENTATION_PLAN.md)
