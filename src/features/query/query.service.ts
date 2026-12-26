import { invoke, Channel } from '@tauri-apps/api/core';
import { publishMetadataChange } from '../explorer/metadata-events';

export interface QueryInput {
    connectionId: string;
    database: string | null;
    sql: string;
    page?: number;
    limit?: number;
    resultLimit?: number;
    count?: boolean;
    requestId?: string;
    timeoutSeconds?: number;
}
export type QueryCell = { kind: 'null' } | { kind: 'text' | 'hex'; value: string };
export interface QueryResult {
    columns: { name: string; dataType: string }[];
    rows: QueryCell[][];
    affectedRows: string;
    lastInsertId: string;
    elapsedMs: number;
    truncated: boolean;
    page?: number | null;
    limit?: number | null;
    total?: number | null;
    hasNext?: boolean;
    firstBatchMs?: number;
    clientElapsedMs?: number;
}
type QueryBatch = { columns: QueryResult['columns']; rows: QueryCell[][]; offset: number };
export type QueryProgress = { received: number; elapsedMs: number; preview: QueryResult };
async function streamQuery(input: QueryInput, onProgress: (progress: QueryProgress) => void, signal?: AbortSignal): Promise<QueryResult> {
    const started = performance.now();
    let firstBatchMs: number | undefined;
    const rows: QueryCell[][] = [];
    const channel = new Channel<QueryBatch>();
    let failure: Error | undefined;
    let preview: QueryResult | undefined;
    let lastUpdate = 0;
    let wake: (() => void) | undefined;
    let active = true;
    channel.onmessage = batch => {
        if (!active || failure) return;
        if (batch.offset !== rows.length || !batch.rows.length) {
            failure = new Error('Query stream sequence mismatch. Partial results discarded.');
            wake?.(); return;
        }
        for (const row of batch.rows) rows.push(row);
        if (firstBatchMs === undefined) firstBatchMs = performance.now() - started;
        if (!preview) preview = { columns: batch.columns, rows: rows.slice(0, 256), affectedRows: '0', lastInsertId: '0', elapsedMs: 0, truncated: false };
        const now = performance.now();
        if (!lastUpdate || now - lastUpdate >= 250) {
            lastUpdate = now;
            onProgress({ received: rows.length, elapsedMs: now - started, preview });
        }
        wake?.();
    };
    const abandon = () => {
        failure = new Error('Query tab closed. Partial results discarded.');
        active = false;
        rows.length = 0;
        preview = undefined;
        channel.onmessage = () => {};
        wake?.();
    };
    signal?.addEventListener('abort', abandon, { once: true });
    try {
        if (signal?.aborted) { abandon(); throw failure; }
        const result = await invoke<QueryResult & { streamedRows: number }>('database_mysql_execute_stream', { input, onBatch: channel });
        // The command reply and channel callbacks may be delivered separately.
        if (!failure && rows.length < result.streamedRows) await new Promise<void>((resolve, reject) => {
            const timer = setTimeout(() => { wake = undefined; reject(new Error('Query stream delivery timed out. Partial results discarded.')); }, 10000);
            wake = () => { if (failure || rows.length >= result.streamedRows) { clearTimeout(timer); wake = undefined; resolve(); } };
            wake();
        });
        if (failure) throw failure;
        if (rows.length !== result.streamedRows || result.rows.length) throw new Error('Incomplete query stream. Partial results discarded.');
        return { ...result, rows, firstBatchMs };
    } finally { signal?.removeEventListener('abort', abandon); active = false; channel.onmessage = () => {}; wake = undefined; preview = undefined; }
}
export function executeQuery(input: QueryInput, onProgress?: (progress: QueryProgress) => void, signal?: AbortSignal): Promise<QueryResult> {
    // hexora-performance-v1
    const start = performance.now();
    return (onProgress && input.page == null && (input.resultLimit ?? 1000) >= 50000 && /^\s*SELECT\b/i.test(input.sql) ? streamQuery(input, onProgress, signal) : invoke<QueryResult>('database_mysql_execute', { input })).then(result => {
        const clientElapsedMs = performance.now() - start;
        recordQueryTiming({ durationMs: clientElapsedMs, backendMs: result.elapsedMs, rows: result.rows.length, ok: true, firstBatchMs: result.firstBatchMs });
        publishMetadataChange(input.connectionId, input.sql);
        return { ...result, clientElapsedMs };
    }, error => {
        recordQueryTiming({ durationMs: performance.now() - start, backendMs: null, rows: 0, ok: false });
        publishMetadataChange(input.connectionId, input.sql);
        throw error;
    });
}

export function cancelQuery(requestId: string): Promise<boolean> { return invoke<boolean>('database_mysql_cancel', { requestId }); }

export type QueryTiming = { durationMs: number; backendMs: number | null; rows: number; ok: boolean; firstBatchMs?: number };
const queryTimings: QueryTiming[] = [];
function recordQueryTiming(sample: QueryTiming): void {
    queryTimings.push(sample);
    if (queryTimings.length > 200) queryTimings.shift();
}
export function getQueryTimings(): QueryTiming[] { return queryTimings.map(sample => ({ ...sample })); }
export function clearQueryTimings(): void { queryTimings.length = 0; }
if (import.meta.env.DEV) {
    Object.defineProperty(window, 'hexoraPerformance', { configurable: true, value: Object.freeze({ samples: getQueryTimings, clear: clearQueryTimings }) });
}
