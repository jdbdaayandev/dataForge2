# Phase 12.7–12.8 acceptance checks
Use a disposable schema and an account with appropriate privileges. Never enable an unknown event in production.
- Open existing event/view: definition and metadata appear; no SQL writes.
- Create event: SHOW CREATE EVENT confirms disabled, daily schedule, SELECT 1 body.
- Enable/disable test event: verify status in information_schema.EVENTS. Global scheduler is not changed.
- Create view: SELECT from view returns 1; SQL SECURITY INVOKER.
- Drop disposable objects after confirmation; refresh Explorer.
- Change definition externally before Apply: stale definition must be rejected.
- Check denied privileges, duplicate names, system schemas, disconnect, and timeout.
- Regression: procedure execution, function and trigger workspaces, table workspace.
- Run npm run typecheck and cargo check in src-tauri; test MySQL 5.6 and 8.x and MariaDB.
