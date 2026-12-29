# Consolidated UI source update
Baseline: uploaded Hexora-Full-Source.zip (f44c5ba9ad41e9300d3465c64c82aeb8c78b1d58), plus UI Restoration, Performance Consolidation and Sensitive Workspace updates. No new dependencies or Rust changes in this consolidation.

Eight tools share the existing workspace tab strip and keep state when switching tabs: sensitive detector, security auditor, index advisor, automation management, workflow designer, anonymization, generator and migration. SQL Advisor is inline in the query workspace. The existing performance dashboard incorporates health recommendations. Centralized controls and theme tokens are reused; confirmation dialogs remain dialogs. Generator, migration and anonymization have close guards during active operations.

Validation: TypeScript/TSX syntax transpilation and registry assertions only. Full project typecheck, Vitest, Rust build, live database and visual checks require the local development environment. This is not a production-ready certification. Scheduled backup manager, legacy comparison/transfer dialogs and some feature-specific controls remain. Sensitive detection engine consolidation and unfinished native execution integrations remain. The legacy migration entry from other comparison callers retains its existing dialog fallback.

Use a separate directory or Git checkpoint before replacing local files. Run npm ci, npm run typecheck, npx vitest run, npm run tauri dev. Verify each tool, tab switching, theme changes and close behavior before committing.
