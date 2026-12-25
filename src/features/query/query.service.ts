import { invoke } from '@tauri-apps/api/core';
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
}
export function executeQuery(input: QueryInput): Promise<QueryResult> {
    // hexora-performance-v1
    const start = performance.now();
    return invoke<QueryResult>('database_mysql_execute', { input }).then(result => {
        recordQueryTiming({ durationMs: performance.now() - start, backendMs: result.elapsedMs, rows: result.rows.length, ok: true });
        publishMetadataChange(input.connectionId, input.sql);
        return result;
    }, error => {
        recordQueryTiming({ durationMs: performance.now() - start, backendMs: null, rows: 0, ok: false });
        throw error;
    });
}

export function cancelQuery(requestId: string): Promise<boolean> { return invoke<boolean>('database_mysql_cancel', { requestId }); }

export type QueryTiming = { durationMs: number; backendMs: number | null; rows: number; ok: boolean };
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
