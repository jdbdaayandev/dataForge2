# Phase 12 acceptance checks
Run against disposable databases on MySQL 5.6, 5.7, 8.x and MariaDB. Record version, account privileges, pass/fail and error output. Do not use production data.

- [ ] npm run typecheck; cargo check; cargo test object_management; npm run tauri dev.
- [ ] Open each of the five object types; definition and info match SHOW CREATE; refresh and copy work; theme changes propagate.
- [ ] Disconnect/reconnect; no stale definition can be executed.
- [ ] Create starter procedure/function/trigger/event/view; refresh Explorer; verify exact SQL and disabled event.
- [ ] Change routine comment; enable/disable disposable event; confirm event scheduler behavior separately.
- [ ] Drop each disposable object only after confirmation; cancel leaves it unchanged.
- [ ] Modify object externally after opening; stale preview must be rejected.
- [ ] Protected schema, invalid identifier, invalid comment and mismatched preview rejected.
- [ ] CALL with zero parameters, IN text, numeric conversion, NULL, multiple result sets, errors and timeout. OUT/INOUT rejected.
- [ ] CALL result truncation and uncertain execution warnings; never blindly retry.
- [ ] Dependencies: trigger table, view references, reverse references; unsupported metadata shows warning.
- [ ] Restricted account cannot perform unauthorized actions; hidden definitions fail safely.
- [ ] Existing table/query/backup/comparison workflows unaffected.

Known gaps: starter bodies only; no empty-folder creation, body replacement, custom event schedules, OUT/INOUT, complete dependency graph or guaranteed cancellation. DDL is nontransactional and revalidation is not atomic with execution. No claim of production readiness until live checks pass.
