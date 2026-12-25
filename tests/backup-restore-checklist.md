# Phase 10.10 acceptance checks
Use disposable databases and trusted backups only. Run cargo test --lib from src-tauri. Run npm run typecheck and npm run tauri dev from root.
- Back up a small InnoDB database with NULL, Unicode, binary, BIT, generated and auto-increment columns. Restore to an empty database and compare counts and values.
- Repeat with gzip. Truncate a copy of the SQL file before its footer; restore must fail before writing. Corrupt a gzip copy; restore must fail before writing.
- Existing destination file must not change. Cancel a large backup and check that no final or .part file remains after completion.
- Cancel restore during preflight and execution separately; inspect target for partial objects after execution cancellation.
- Nonempty target must be rejected. Advanced objects and external dumps remain unsupported for restore.
- Verify workspace defaults, toolbar and Explorer open-database guards, completion screen and actual output path.
- Repeat on MySQL 5.6, 5.7, 8.x and MariaDB where available. Do not use production data.
