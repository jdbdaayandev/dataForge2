# Phase 14.9 security hardening

Run `node scripts/security-hardening.cjs` from project root. Review warnings. `--apply` sets a production-only CSP when none exists, preserves devCsp and other settings, and saves a backup. It refuses existing different policies or detected inline scripts. Move inline splash scripts into bundled external files before applying if needed. The scan is heuristic, not a security audit. Inline styles remain allowed for React/Monaco. No remote licensing endpoint is allowed from the webview; future Rust HTTPS client is unaffected.

## Release verification
- Review capability JSON and any TOML capabilities manually; remove only unused permissions after testing. Never grant broad shell, filesystem or remote webview access. Custom Rust commands need their own validation and authorization.
- Run npm run typecheck, npm run tauri dev, cargo test licensing (inside src-tauri), then npm run tauri build for a local release test. Do not distribute yet.
- Verify splash, Monaco workers, themes, query execution, native file pickers, backup/recovery and exports in the release build. Check CSP console errors. Restore tauri.conf.json.phase149.bak if incompatible and review policy before release.
- Confirm release paid IPC operations reject Community; development bypass must not ship. Verify no secrets in IPC errors, logs, source, installer or git history. Do not log activation keys, device seeds or database passwords.
- Review release profile (strip symbols, LTO as appropriate after benchmarks); never treat obfuscation as authorization. Sign installers and future updates with separate protected keys. Run cargo audit and npm audit when network available; review findings rather than blindly applying upgrades.
- Production signing key, activation server, online revocation, full IPC coverage and release signing are outstanding. This package does not implement them.
