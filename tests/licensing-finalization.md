# Phase 14.10 regression gate
Run from project root: `node scripts/check-licensing.cjs --test`, then `npm run typecheck` and `npm run tauri dev`. The script is read-only apart from Cargo build outputs. It checks integration anchors, not semantic security. Do not run registration scripts blindly if an anchor fails.

Manual checks on disposable database:
- Help > License Management opens, refreshes, and reports stable device ID across restarts. No activation key is persisted by the UI.
- Debug build retains existing features; run a locally built release to verify Community can browse/edit and guarded synchronization and advanced transfers reject before mutation. Check all alternate entry points separately.
- Verify Monaco, themes, file pickers and recovery backup in a release build with CSP enabled.
- Never delete real credentials or change the production machine clock for tests. Use isolated Windows account/VM for credential and clock tests.
- Verify signed license tampering, wrong device, expiration and offline boundaries using existing Rust fixtures.

Release blockers: production trusted_key returns None, activation and renewal API absent, proof of possession absent, revocation absent, no live paid license test, incomplete entitlement coverage (including backup/restore and frontend exports), clock protection best effort, installer/update signing and full IPC review pending. Do not ship as commercial-ready. Phase 14 foundation milestone only.
