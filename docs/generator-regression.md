# Hexora 19.1.8 — Generator release gate

Run `node scripts/regression-generator.cjs` from the project root. It requires all 15 historical suites and local dependencies. No database writes are performed by the runner itself; review test code before running. Record output and version/commit. A passing unit suite is not a security certification.

## Manual acceptance (disposable database only)

| ID | Test | Expected |
|---|---|---|
| G01 | Preview same seed twice | Same generated rows, no database writes |
| G02 | Insert 1000 rows into empty InnoDB test table | Exact count increase, no deleted records |
| G03 | Cancel 1M row generation | Committed batches remain; UI reports actual committed count |
| G04 | Cause later batch constraint failure | Earlier batches remain; error visible; count independently verified |
| G05 | Physical FK and region/province logical mapping | No orphan or mismatched tuples using independent LEFT JOIN checks |
| G06 | Empty parent, changed schema, circular dependencies | Generation blocked before writes |
| G07 | BIGINT reference beyond JS safe integer | Exact ID preserved |
| G08 | Email and bcrypt test accounts | Name correlation, configured domain, application verifies test password |
| G09 | Age and transaction total | Correct derived values for selected rules |
| G10 | Export SQL and import into disposable schema | Correct row count and escaped text; existing output file not overwritten |
| G11 | Profile round trip, duplicate name, malformed/oversize JSON | Valid import, no overwrite, invalid rejected |
| G12 | Restart app | Saved profiles retained |
| G13 | Disconnect during insert | No false success; independently verify committed count |
| G14 | Unlicensed batch IPC / unauthorized window | Backend rejects request independently of UI |
| G15 | MySQL 5.6, 8.x and MariaDB | Repeat relevant checks on each supported version |

## Security review
- Verify SQL export escaping against target SQL modes and charset; reject unsupported modes or document restrictions.
- Verify direct import uses bound values, validated identifiers, strict session SQL mode, authorized connection and InnoDB. Never disable foreign key checks.
- Review IPC entitlement, authorization and batch bounds in current Rust source. UI checks alone are insufficient.
- Use only synthetic values. Shared bcrypt test credentials must never be used in production. Profile JSON and local storage are unencrypted.
- Logical references are sampled, not transactionally guaranteed against concurrent parent changes. Exported SQL can become stale.
- Verify cancellation and error accounting, including a lost connection after commit. Never claim rollback of previously committed batches.
- Review dependency advisories and release CSP separately; do not equate passing tests with a penetration test.

Release gate: all automated checks pass, manual cases recorded per supported database version, unresolved issues documented and approved. No production database required.
