import { invoke } from '@tauri-apps/api/core';

export interface QueryInput {
    connectionId: string;
    database: string | null;
    sql: string;
}
export type QueryCell = { kind: 'null' } | { kind: 'text' | 'hex'; value: string };
export interface QueryResult {
    columns: { name: string; dataType: string }[];
    rows: QueryCell[][];
    affectedRows: string;
    lastInsertId: string;
    elapsedMs: number;
    truncated: boolean;
}
export function executeQuery(input: QueryInput): Promise<QueryResult> {
    return invoke<QueryResult>('database_mysql_execute', { input });
}
