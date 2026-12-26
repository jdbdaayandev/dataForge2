# Phase 15.5.4.4
Autocomplete cache: 64 entries per provider, 30-second TTL, LRU eviction, periodic expiry sweep, idempotent disposal and identity-checked failure cleanup. In-flight database requests are not cancelled by eviction. No query result or connection cache changes.

Run npm run typecheck and node scripts/hexora-regression.cjs. Open SQL editor, verify keyword/table/column completion, switch databases, wait 35 seconds and repeat, close and reopen tab. Verify no stale suggestions. Repeat with multiple tabs. Compare production profiling under the same workload; no guaranteed memory savings.
