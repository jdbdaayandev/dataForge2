import type { QueryResult } from '../query/query.service';

export interface TableColumn {
    name: string;
    dataType: string;
    nullable: boolean;
    defaultValue: string | null;
    extra: string;
    autoIncrement: boolean;
    generated: boolean;
}
export interface TableMetadata { columns: TableColumn[]; primaryKey: string[] }

export function parseTableMetadata(fields: QueryResult, indexes: QueryResult): TableMetadata {
    if (fields.truncated || indexes.truncated || !fields.rows.length) throw new Error('Incomplete table metadata.');
    function value(result: QueryResult, row: QueryResult['rows'][number], name: string): string | null {
        const i = result.columns.findIndex(c => c.name.toLowerCase() === name.toLowerCase());
        const cell = row[i];
        if (!cell) throw new Error(`Invalid metadata field: ${name}`);
        // SHOW metadata can be reported with binary collation on newer servers.
        // Decode only metadata, never actual binary table values.
        if (cell.kind === 'hex') {
            if (!/^(?:[0-9a-f]{2})*$/i.test(cell.value)) throw new Error(`Invalid metadata field: ${name}`);
            try {
                const bytes = Uint8Array.from(cell.value.match(/../g) ?? [], pair => parseInt(pair, 16));
                return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
            } catch {
                throw new Error(`Invalid metadata encoding: ${name}`);
            }
        }
        return cell.kind === 'null' ? null : cell.value;
    }
    function required(result: QueryResult, row: QueryResult['rows'][number], name: string): string {
        const v = value(result, row, name);
        if (v === null) throw new Error(`Missing metadata field: ${name}`);
        return v;
    }
    const columns = fields.rows.map(row => {
        const extra = required(fields, row, 'Extra');
        const nullable = required(fields, row, 'Null');
        if (!['YES','NO'].includes(nullable)) throw new Error('Invalid column nullability.');
        return { name: required(fields,row,'Field'), dataType: required(fields,row,'Type'), nullable: nullable === 'YES', defaultValue: value(fields,row,'Default'), extra, autoIncrement: /\bauto_increment\b/i.test(extra), generated: /\b(?:virtual|stored|persistent)\s+generated\b/i.test(extra) };
    });
    const keys = indexes.rows.filter(row => required(indexes,row,'Key_name') === 'PRIMARY').map(row => ({ name: required(indexes,row,'Column_name'), sequence: Number(required(indexes,row,'Seq_in_index')) })).sort((a,b) => a.sequence-b.sequence);
    if (keys.some((k,i) => k.sequence !== i+1 || !columns.some(c => c.name === k.name && !c.nullable)) || new Set(keys.map(k=>k.name)).size !== keys.length) throw new Error('Invalid primary key metadata.');
    return { columns, primaryKey: keys.map(k=>k.name) };
}
