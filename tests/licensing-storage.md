# Phase 14.5 — Secure license storage foundation

Run `cargo test licensing` from src-tauri. Four new tests cover envelope encoding and size/schema rejection; existing signature tests cover tampering and expiry. No tests access the real credential vault.

Storage is internal only: save_verified and load_verified require a trusted verification key, key ID, locally derived device ID and current time from future Rust activation code. No production key is configured and licensing_status remains Community. No new IPC or activation UI behavior. The Windows generic credential limit is 2560 bytes; server must issue compact envelopes within this limit. Credential storage is OS-user scoped, not hardware-backed. The process mutex does not coordinate multiple processes. Clearing local storage does not revoke a server activation. Windows credential round-trip, actual activation, expiry status integration and enforcement must be tested when wired up. Never use a test signing key in production.
