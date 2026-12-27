# Hexora — Administration security review (17.9.1)

Scope: seven administration Rust modules from delivered phase packages. This is a source review, not a penetration test or production approval.

## Findings
- Main-window checks exist on inspected commands. A window label and renderer-supplied confirmation are not an independent authorization boundary; compromised renderer code can invoke commands. Database grants remain the primary server-side enforcement. Review production IPC capabilities and connection authorization separately.
- Account and maintenance SQL builders use restricted identifiers and operation allowlists; process IDs are parsed numerically. Legacy GRANT checks NO_AUTO_CREATE_USER. These controls need live tests against supported server versions.
- Maintenance previously continued within a batch when the server returned error/warning rows without a transport error. This package stops at any result without explicit OK or with warnings/errors, retaining server messages. This conservative policy may stop on benign warnings.
- Process identity is revalidated but a race remains; observer ID is renderer supplied and other pooled connections are not protected.
- Account SQL contains passwords in memory; verify SQLx logging is disabled and server logging policies independently. Process previews and engine diagnostics may expose sensitive SQL. Avoid exporting or sharing them without review.
- Timeouts do not prove server-side cancellation. Verify state before retrying.

## Local acceptance checks (disposable server only)
1. Run node scripts/audit-administration.cjs, npm run typecheck, cargo test --manifest-path src-tauri/Cargo.toml.
2. Verify restricted database user cannot grant privileges or terminate another user's session.
3. Verify system schema maintenance and InnoDB repair are rejected, even when invoked directly via IPC.
4. Verify a maintenance batch stops on a warning/error or missing OK and retains previous results; remaining targets must not execute.
5. Verify current-account rename/drop and privilege changes are rejected.
6. Verify query/connection termination requires confirmation and rejects changed targets.
7. Verify diagnostic data is not written to query history or logs; inspect release logs with synthetic credentials only.
8. Review TLS settings, production CSP, Tauri capabilities, dependency advisories, signing and independent security testing before deployment.

Source checks are heuristic and do not establish runtime enforcement. No production certification is claimed.
