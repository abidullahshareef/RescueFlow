<p align="center"><img src="apps/web/app/icon.svg" width="52" height="52" alt=""></p>

<h1 align="center">RescueFlow</h1>

<p align="center"><strong>Recover failed deliveries with the customer in control.</strong></p>

<p align="center">
  <a href="#run-the-pilot">Quick start</a> ·
  <a href="#follow-a-case">Demo walkthrough</a> ·
  <a href="ARCHITECTURE.md">Architecture</a> ·
  <a href="docs/REFERENCE.md">API &amp; data</a> ·
  <a href="docs/README.md">All guides</a>
</p>

[![RescueFlow checks on main](https://github.com/abidullahshareef/RescueFlow/actions/workflows/checks.yml/badge.svg?branch=main)](https://github.com/abidullahshareef/RescueFlow/actions?query=branch%3Amain)
[**Phase 2 pilot**](https://github.com/abidullahshareef/RescueFlow/tree/main) · [Verification record](docs/quality/COMPONENT_VERIFICATION.md) · [Deployment checklist](docs/DEPLOYMENT.md)

A failed delivery creates a non-delivery report (NDR). RescueFlow opens a conversation, asks the customer what should happen next, and sends unclear cases to an operator. The desk counts a rescue only when a new delivery attempt is confirmed. The final delivery is a separate outcome.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screens/desk-dark.png">
  <img src="docs/screens/desk-light.png" alt="Recovery desk showing reattempts by intake time, cases approaching cutoff and the human review queue" width="100%">
</picture>

[Precision Light](docs/screens/desk-light.png) · [Obsidian Dark](docs/screens/desk-dark.png) · [View 60 browser captures across phone, tablet and desktop](docs/quality/Browser-review.pdf)

> [!IMPORTANT]
> This branch uses **synthetic shipments and simulated carrier actions**. The demo lets anyone with access select an admin role. Keep it private and use fictional data. Real carrier updates, customer identity verification and outbound messaging still require integration.

## Run the pilot

Use Node.js 24, pnpm 11.25.0, Python 3.12, uv, Bash 4.3+ and curl.

```bash
git clone --branch main https://github.com/abidullahshareef/RescueFlow.git
cd RescueFlow
bash scripts/install.sh
bash scripts/demo.sh
```

Open **/dashboard** on web port **3000**. The script migrates SQLite, seeds 1,900 shipments across six brands and starts the API and embedded worker on port 8100. The demo runs without provider credentials. Press **Ctrl+C** to stop both servers.

<details>
<summary><strong>Check readiness, change ports or recover an empty chart</strong></summary>

Run these from another terminal with the default ports.

```bash
curl -fsS http://127.0.0.1:8100/health/ready
curl -fsS http://127.0.0.1:3000/api/v1/config
```

Both responses should include `"demo":true`. The first also includes `"status":"ready"`. If the ports are busy, use `DEMO_WEB_PORT=3200 DEMO_API_PORT=8200 bash scripts/demo.sh`.

The script preserves `apps/api/demo.db` between runs. Keep it together with `apps/api/rescue.key`. Seeded timestamps stay fixed while the chart window moves. Select **Last 30 days** or create a fresh case to see activity.

</details>

## Follow a case

| Step | What to do | What to look for |
| --- | --- | --- |
| 1 · Intake | Open **Shipments → New case**. Enter a unique fictional air waybill (AWB) such as `RFTEST001`. Choose Orbit, Customer unreachable and English. | The shipment inspector opens with a timeline. |
| 2 · Customer | Open **Customer demo → Reschedule**. Pick a date and time in IST. | The customer can review the proposed slot before anything is queued. |
| 3 · Confirm | Confirm once. Use a second staff tab to search for the AWB with **Ctrl/⌘ K**. | The worker checks the simulated carrier record before issuing a receipt. The queue updates automatically. |
| 4 · Handoff | Search for `DLV82740193`. Open the conversation and choose **Take over case**. | Automation pauses. Edit the Hinglish suggestion before sending. **Resume agent** releases ownership when safe. |

<details>
<summary><strong>See the customer and operator views</strong></summary>

<table>
<tr><th width="27%">Customer chat</th><th>Operator handoff</th></tr>
<tr>
<td valign="top">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screens/customer-dark.png">
  <img src="docs/screens/customer-light.png" width="100%" alt="Customer choosing a recovery option on a phone">
</picture>
</td>
<td valign="top">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screens/handoff-dark.png">
  <img src="docs/screens/handoff-light.png" width="100%" alt="Operator reviewing the customer transcript, evidence and an unsent suggested reply">
</picture>
</td>
</tr>
</table>

The customer can use English, Hindi, Hinglish or Tamil. Try **कल सुबह**, **Kal subah** or **நாளை காலை** in a new unreachable-customer case. Sending **STOP** suppresses further automation for that case. Use a fresh case for another scenario.

</details>

<details>
<summary><strong>Explore permissions and more recovery scenarios</strong></summary>

Sign out in the account menu and choose a demo role.

| Role | Capabilities |
| --- | --- |
| Viewer | Inspect shipments, conversations, audit records, policies and analytics. |
| Operator | Also claim cases, reply as the assigned owner and return eligible cases to automation. |
| Admin | Also create cases and change versioned brand policies. |

For an address issue, try a fictional street, demo PIN `560001` and a landmark. For an order the customer does not recognize, check for human escalation. A change from cash on delivery to prepaid only changes the requested payment mode. See the [conversation guide](apps/api/ENGINE.md) for consent and return rules.

</details>

## Inside the pilot

<!-- project:begin -->
**Next.js 16.5.3** · React 19.3.1 · FastAPI 0.168.4 · [11 SQL tables](docs/REFERENCE.md#database) · Alembic `002`
<!-- project:end -->

| Area | Start here |
| --- | --- |
| Understand a decision | [Architecture and diagrams](ARCHITECTURE.md) · [Language and policy engine](apps/api/ENGINE.md) |
| Build a client | [Routes, inputs and database keys](docs/REFERENCE.md) · [TypeScript contracts](packages/contracts/index.ts) |
| Operate a private instance | [API configuration](apps/api/README.md) · [Deployment and rollback](docs/DEPLOYMENT.md) · [Security](SECURITY.md) |
| Change or test the application | [Contributing](CONTRIBUTING.md) · [Browser verification](docs/quality/COMPONENT_VERIFICATION.md) |
| Plan a live pilot | [Carrier integration](docs/integrations/TMS_INTEGRATION.md) · [Release gates](docs/DEPLOYMENT.md#external-gates) |

## Deploy the private pilot

[**Free hosting setup**](docs/DEPLOYMENT.md#1-free-hosting-for-a-personal-pilot) · [Neon Free](https://console.neon.tech/) · [Deploy the API on Render](https://render.com/deploy?repo=https://github.com/abidullahshareef/RescueFlow) · [Connect Vercel](https://vercel.com/mas-5067/rescueflow/settings/environment-variables)

For personal, non-commercial use within provider limits, the blueprint requests a single Free web service. Bring a separate Neon Free database. The API can sleep, and queued work resumes on the next visit. Keep all credentials in the host's private settings.

[Configure Vercel and FastAPI](docs/DEPLOYMENT.md#vercel-and-a-hosted-api) before sending traffic. Vercel uses the [Services configuration](vercel.json) at the repository root to build `apps/web` from `main`. It needs a separate private API with persistent storage. [Check the current deployment](https://vercel.com/mas-5067/rescueflow) and compare its revision to GitHub with `node apps/web/check-deployment.mjs "$(git rev-parse HEAD)"`. The GitHub badge above reports application tests only.

## Verify a change

From a clean checkout after installation, run the production checks on an isolated database.

```bash
bash scripts/verify.sh
```

This runs Ruff, pytest, TypeScript, the production build, Alembic checks a private staff and customer exchange in two isolated Chromium sessions, and demo journeys with desktop axe scans. It expects Chromium at `/usr/bin/chromium`. See [browser setup and targeted checks](CONTRIBUTING.md#run-checks) for a bundled browser, Firefox, WebKit or a separate PostgreSQL and Redis test.
