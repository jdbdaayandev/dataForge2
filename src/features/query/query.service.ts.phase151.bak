import { invoke } from '@tauri-apps/api/core';

export interface QueryInput {
    connectionId: string;
    database: string | null;
    sql: string;
    page?: number;
    limit?: number;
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
    return invoke<QueryResult>('database_mysql_execute', { input });
}

export function cancelQuery(requestId: string): Promise<boolean> { return invoke<boolean>('database_mysql_cancel', { requestId }); }
