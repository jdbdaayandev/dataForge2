# Phase 13.3 acceptance checks
Run `cargo test guardian` in src-tauri. No database is needed for unit tests.
Check DROP, TRUNCATE, ALTER DROP/DISCARD/TRUNCATE, CREATE OR REPLACE,
GRANT/REVOKE, RESET/PURGE/KILL/SHUTDOWN, INSTALL/UNINSTALL, SET GLOBAL/PERSIST,
SELECT INTO OUTFILE/DUMPFILE. All are critical advisory results.
Quoted words and ordinary comments must not trigger keyword matches.
Unknown syntax and executable comments require confirmation. This scanner is
not a SQL parser; false positives and missed patterns are possible. It does
not enforce execution policy or determine actual server privileges.
