# Phase 15.5.4.3
Apply after 15.5.4.2. No dependencies.

Closed query tabs discard in-flight streaming buffers and retry best-effort backend cancellation. Completed result cleanup remains unchanged. Explicit Monaco model disposal uses the wrapper's existing default; no global model or worker disposal. Cancellation is not rollback.

Verify typecheck and regression checks. Switch between two query drafts, verify SQL remains intact, DDL opens, autocomplete works, and dirty-close protection remains. Run a large SELECT in a disposable test database and close its tab while running if the UI permits. Verify no stale results appear in a new tab. Repeat open/run/close five times, allowing 30 seconds between cycles; compare post-close private memory after warm-up. Do not force GC or expect cold-start memory after Monaco has loaded.
