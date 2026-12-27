# Modeling acceptance — Phase 18.11
Run `node scripts/regression-modeling.cjs`, `npm run typecheck`, `npx vitest run tests/model-history.test.ts tests/model-regression.test.ts`, and `cargo test --manifest-path src-tauri/Cargo.toml`.

Manual acceptance (disposable database only):
- Database menu opens modeling; Home remains unchanged; hide/reopen retains draft.
- Light, Dark, AMOLED, Sepia: check minimap, controls, nodes, SQL preview and both designers. Dialogs must fit content and scroll on small windows.
- Create/edit tables, connect foreign keys, reject incompatible columns, undo/redo drag and removal, arrange both directions.
- Reverse engineer a small schema; check warnings and compare against target. No writes should occur.
- Generate SQL, review and execute manually on disposable schema; verify constraints.
- Save/open model, reject malformed file, cancel replacement; export SVG/PNG/PDF and open each output.
- Check large model responsiveness and disconnect during metadata import.

Limitations: source markers do not establish security. Reverse metadata can omit unsupported attributes; generated SQL is not a faithful backup. Comparison is conservative, no automatic execution. Native downloads, runtime theme behavior and independent security review remain acceptance items.
