# Hexora — Phase 17.9.2 acceptance checklist

Run from repository root after applying Phase 17.9.1. Use a disposable local database, never production. Keep a backup. Test with a privileged test administrator and a restricted test account. Record server version, build commit, outcome and evidence for each check.

## Automated gates

```bash
node scripts/regression-administration.cjs
npm run typecheck
npx vitest run tests/performance-metrics.test.ts tests/innodb-analysis.test.ts tests/storage-metrics.test.ts
cargo test --manifest-path src-tauri/Cargo.toml
```

If registration is missing, rerun the corresponding `scripts/register-*.cjs` script and inspect the diff. Source checks are not authorization proofs. Do not mark runtime checks passed based on source markers.

## Manual acceptance

| Area | Procedure | Expected |
|---|---|---|
| Overview | Open administration on each supported test server | Correct identity and statistics |
| Accounts | Create disposable user, change password, rename and delete | Correct server state; current account protected |
| Privileges | Grant/revoke each scope on disposable objects | SHOW GRANTS agrees; broader grants considered |
| Restricted account | Attempt operations without server permissions | Denied without misleading success |
| Process monitor | Run SELECT SLEEP(60) in separate client; refresh and kill query | Statement stops; client stays connected |
| Termination | Terminate a disposable client | Client disconnected; protected sessions rejected |
| Variables/status | Switch global/session and refresh | Values displayed; no configuration changes |
| Performance | Observe two samples, disconnect/reconnect | Rates appear only with valid samples; no stale server data |
| InnoDB | Two physical clients update same test row in transactions | Blocking edge visible; rollback both clients |
| Maintenance | Filter databases, toggle header checkbox, run ANALYZE | Only eligible visible targets; compact result dialog |
| Batch safety | Test >20 disposable tables; induce failure in test environment | Subsequent submissions stop on review; partial results visible |
| Storage | Capture baseline, refresh after test maintenance | Signed allocation change; unknown values remain unknown |
| Themes | Repeat dialogs in light/dark themes | Stable checkbox size, sticky headers, no clipped controls |
| Security | Review IPC authorization, logs and restricted accounts | No credentials in app logs; server-side permission enforcement |

Test MySQL 5.6, MySQL 8.x and MariaDB 10.1 or other supported versions separately. Record unsupported diagnostic views rather than treating them as empty success. A timeout can leave a server operation running; verify server state before retrying. Full release security review remains Phase 21.
