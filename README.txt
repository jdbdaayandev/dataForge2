Hexora Phase 15.2.3 — Query workspace context
Extract over the project root after Phase 15.2.2. No Rust changes.
Run npm run typecheck and npm run tauri dev.
Choose a connection, connect if needed, leave Database as No default database.
Run CREATE DATABASE hexora_context_test; SHOW DATABASES; as a script and review Guardian.
Use fully qualified table names when no default database is selected.
USE, transactions and routines in scripts remain unsupported because each statement uses a separate session. Existing Guardian recovery and production policies remain in effect.
Switching connection clears the selected database and prior results, preserves SQL draft, and asks confirmation for nonempty SQL.
Syntax and splitter tests passed; full typecheck and live UI/database testing pending.
