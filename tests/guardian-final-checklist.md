# Phase 13.10 acceptance checklist (not executed)
Use disposable MySQL/MariaDB databases only.
- SELECT * FROM tbl_user: runs without dialog in development; pagination/count should work.
- SELECT id,email FROM tbl_user LIMIT 10: runs without dialog.
- SELECT with WHERE, quoted identifiers, function calls or joins: confirmation and existing recovery policy remain.
- SELECT INTO OUTFILE, DROP, unrestricted UPDATE/DELETE: critical warning; Cancel leaves data unchanged.
- Production: SELECT remains blocked; SHOW requires confirmation; scripts blocked.
- Stop during analysis: no SQL sent after cancellation if analysis has not completed.
- Recovery failure: approval disabled; verify backup contents independently.
- Check Timeout and Environment widths and all themes.
- Run cargo test guardian and npm run typecheck; test on MySQL 5.6/5.7/8.x and MariaDB.
Limitations: lexical grammar, no backend-wide enforcement, views may execute functions, backups only selected database and not verified restore, no guarantee against cross-schema effects. Do not rely on Guardian as an authorization boundary.
