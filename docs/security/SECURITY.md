# Security and reliability review

**Pilot policy pending approval.** No production access until tenant, privacy, channel and incident owners sign off. Treat NDR data, attachments and incoming chat as untrusted. Use synthetic records for shared screenshots and development.

## Boundaries and authorization

- Staff log in through OIDC authorization code with PKCE and MFA. Verify issuer, audience, state, nonce, expiry and active membership. Use short server sessions, Secure HttpOnly SameSite cookies, rotation at privilege change, CSRF tokens and origin checks on mutations. Recheck membership on each request, stream replay and worker command. Disconnect revoked sessions.
- Viewer reads masked operational summaries. Operator can claim a case and communicate while assigned. A lead can manage escalations with an audited reassignment procedure. Brand admin edits policy within the tenant. Auditor reads sanitized evidence. No implicit conversation access for configuration roles. Pilot assumes tenant-wide roles. Split tenants when brand isolation is needed until a separate grant table exists.
- Use a high-entropy one-use invitation delivered over an approved private channel. Exchange from a URL fragment and clear it immediately, with no third-party scripts. Proposed 15-minute invitation, 30-minute idle session and 8-hour maximum. Bind to a single conversation. Require independent identity confirmation before showing or changing personal data. Disable sensitive changes if verification is unavailable. AWB and URL possession alone cannot authorize a change.
- Enforce tenant scope with database RLS, transaction-local verified context and composite foreign keys. Deny absent scope. Separate roles for migrations, app, workers and audit reader. Partition caches, quota counters, stream cursors and search digests. Test conflicting identifiers, expired sessions and pooled-connection reuse.
- Protect webhooks using verified provider controls, body bounds, freshness and replay identity. If unavailable use polling only. Verify TLS, constrain HTTPX to configured destinations, prevent redirect leakage and block model-selected URLs. Evaluation is isolated and default-off.

## Data minimization

Encrypt network connections, disks, backups and sensitive columns with versioned envelope keys held outside the database. Keyed digests are scoped and purpose-specific. Keep operator views masked by default. Elevation requires a current assignment, recorded purpose and time limit. Avoid sensitive query strings, clear local state on logout and prevent referrer leakage from AWB routes. Use no-store, strict CSP, frame denial and no session replay. Render message text as text only. Validate payload lengths, enums, locale, ownership and freshness on the server. Rate-limit by tenant, identity, IP and conversation with reserved opt-out admission.

Redact locally before model calls. Suppress request bodies, query strings, sensitive paths, headers, exception locals and provider output from logging, reverse proxies and tracing. Record opaque correlation ID, action class, decision code, actor alias, policy revision, latency and outcome. Audit reads of sensitive data, permission changes, takeover, confirmation, dispatch and sync failures. Forbid app update/delete of the audit ledger. Archive sanitized events in access-controlled immutable storage with managed expiry.

Use managed secret references and separate keys by environment. Never expose credentials to web builds, source control, screenshots or prompts. Bind the supplied evaluation key only to its verified scope. Revoke on completion or incident. Maximum retention from collection is 24 hours for evaluation key material, 30 days for raw content, 90 days for minimized operational metadata and 365 days for sanitized audit, pending legal review. Retain a unique active minimal suppression digest per contact and channel until verified re-consent or mandated deletion. Apply deletion to restored backups before enabling workers.

## Incident playbook

On leakage, isolate impacted tenant, pause dispatch, revoke sessions and keys, preserve sanitized evidence, notify the designated security owner and follow applicable notification obligations. Reconcile in-flight effects before restart. For an uncertain action freeze conflicting actions and follow [TMS reconciliation](../integrations/TMS_INTEGRATION.md). For opt-out sync failure maintain suppression and page operations. Test rotation, restore, redaction and emergency pause before live traffic.
