import { buildTableClauses, emptyView, type TableView } from './table-filter';
import { parseTableMetadata, type TableMetadata } from './table-metadata';
import { executeQuery } from '../query/query.service';
import type { ObjectTab } from '../workspace/useWorkspace';

export function quoteTableIdentifier(value: string): string {
    if (!value || Array.from(value).length > 64 || /[\u0000;]/.test(value)) {
        throw new Error('Unsupported table identifier.');
    }
    return '`' + value.replace(/`/g, '``') + '`';
}

export async function loadTableMetadata(tab: ObjectTab, requestId: string, active: () => boolean): Promise<TableMetadata> {
    if (tab.objectKind !== 'Tables') throw new Error('Only tables can be browsed here.');
    const table = `${quoteTableIdentifier(tab.database)}.${quoteTableIdentifier(tab.name)}`;
    const input = { connectionId: tab.connectionId, database: tab.database, requestId, timeoutSeconds: 60 };
    const fields = await executeQuery({ ...input, sql: `SHOW FULL COLUMNS FROM ${table}` });
    if (!active()) throw new Error('Loading stopped.');
    const indexes = await executeQuery({ ...input, sql: `SHOW INDEX FROM ${table}` });
    return parseTableMetadata(fields, indexes);
}

export async function loadTablePage(tab: ObjectTab, requestId: string, page: number, limit: number, count: boolean, active: () => boolean, metadata: TableMetadata, view: TableView = emptyView(), knownTotal: number | null = null) {
    if (tab.objectKind !== 'Tables') throw new Error('Only tables can be browsed here.');
    if (!Number.isSafeInteger(page) || page < 1 || page > 4294967295 || ![100, 500, 1000].includes(limit)) throw new Error('Invalid pagination.');
    const table = `${quoteTableIdentifier(tab.database)}.${quoteTableIdentifier(tab.name)}`;
    const input = { connectionId: tab.connectionId, database: tab.database, requestId, timeoutSeconds: 60 };
    // Explicit LIMIT works with quoted identifiers without changing the generic SQL parser.
    const {where, order} = buildTableClauses(view, metadata, quoteTableIdentifier);
    let total: number | null = knownTotal;
    if (count) {
        const counted = await executeQuery({ ...input, sql: `SELECT COUNT(*) AS total FROM ${table}${where}` });
        const cell = counted.rows[0]?.[0];
        if (cell?.kind !== 'text' || !/^\d+$/.test(cell.value) || !Number.isSafeInteger(Number(cell.value))) throw new Error('Record count exceeds supported range or is unavailable.');
        total = Number(cell.value);
    }
    if (!active()) throw new Error("Loading stopped.");
    if (total !== null) page = Math.min(page, Math.max(1, Math.ceil(total / limit)));
    const result = await executeQuery({ ...input, sql: `SELECT * FROM ${table}${where}${order} LIMIT ${limit} OFFSET ${(page - 1) * limit}` });
    return { ...result, columns: result.columns.length ? result.columns : metadata.columns.map(c => ({name:c.name,dataType:c.dataType})), page, limit, total, hasNext: !result.truncated && (total === null ? result.rows.length === limit : page * limit < total) };
}
