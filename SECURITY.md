# Security and privacy

**Phase 2 is a synthetic pilot.** Keep it off public networks. Anyone who can reach a demo instance can choose the admin role. Anyone with a demo customer URL can read and write that conversation.

## Report a vulnerability

Use the repository's **Security → Report a vulnerability** option if available. If private reporting is disabled, contact the maintainer through a private channel to arrange a secure exchange. Keep customer data, actual identifiers, credentials, invitation links, cookie values and browser traces out of public issues and pull requests.

Include the affected commit, mode, role, impact and a minimal synthetic reproduction. Share the observed and expected result. Do not send production records.

## Keep environments separate

- Use a separate database, tenant scope and encryption secret for each private environment. Keep demo data separate from private staging. The current tenant boundary relies on application scoping.
- Keep local SQLite files and their generated key out of Git. Use a managed secret store for private credentials. Replacing the encryption secret without a migration can make stored data unreadable.
- Terminate TLS at a trusted proxy. Set the exact `RESCUE_ORIGIN`, restrict API access and avoid logging URLs with shipment identifiers, customer links, request bodies and cookies.
- Demo role selection must remain disabled outside the sandbox. Staff use a password-backed session in private mode. Customer access requires a separately verified identity and an expiring invitation. The pilot does not supply an identity or notification provider.
- Treat opt-out as a case-level suppression signal. Cross-case suppression, transcript redaction and retention controls remain [release gates](docs/DEPLOYMENT.md#external-gates).

## If a secret or customer link leaks

Restrict access to the affected deployment. Revoke the exposed credential or session at its source and invalidate affected invitations. Preserve a restricted audit trail for investigation. Coordinate any encryption-key change with a recoverable backup and re-encryption plan. Check the operation history before restarting dispatch. An uncertain carrier outcome needs reconciliation before any replay.

[Current access model](apps/api/README.md) · [Operational checklist](docs/DEPLOYMENT.md) · [Original security design](docs/security/SECURITY.md)
