# Hexora 10.1 — Backup inventory
Extract into project root, run `node scripts/register-backup.cjs`, then `npm run typecheck` and `npm run tauri dev`.
This phase adds a read-only inventory command and frontend service; no UI or backup file writing yet. Inventory lists visible tables/views and approximate row counts. Routines, triggers and events will be inventoried in a later phase. A future backup must handle consistent snapshots, nontransactional tables, concurrent DDL, atomic publication and restore validation. Do not treat inventory as a backup.
