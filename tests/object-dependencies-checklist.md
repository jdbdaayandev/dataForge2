# Dependency inspection manual regression
- Create a trigger on a test table; verify its owning table appears.
- Create a view over a test table and another view over that view; check both directions on servers exposing VIEW_TABLE_USAGE.
- On older MySQL/MariaDB, verify unavailable metadata is reported rather than claiming no dependencies.
- Open procedure/event: verify explicit coverage warning.
- Disconnect and reopen; refresh and switch tabs during loading.
- Verify no DDL or CALL is issued by dependency inspection.
- Verify procedure execution and managed object actions still work.
