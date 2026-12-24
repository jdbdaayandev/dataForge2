import type { TableMetadata } from './table-metadata';
export type FilterOperator = 'eq' | 'contains' | 'gt' | 'lt' | 'null' | 'notnull';
export interface TableFilter { column: string; operator: FilterOperator; value: string }
export interface TableView { filters: TableFilter[]; sort: string; descending: boolean }
export const emptyView = (): TableView => ({filters: [], sort: '', descending: false});
export function buildTableClauses(view: TableView, metadata: TableMetadata, quote: (s:string)=>string) {
    const column = (name:string) => { if (!metadata.columns.some(c=>c.name===name)) throw new Error('Unknown filter column.'); return quote(name); };
    // Hex encoding avoids SQL string escaping and SQL-mode-dependent backslashes.
    const literal = (value:string) => { if(value.length>4096) throw new Error('Filter value is too long.'); return `CONVERT(X'${Array.from(new TextEncoder().encode(value), b=>b.toString(16).padStart(2,'0')).join('')}' USING utf8mb4)`; };
    if(view.filters.length>10) throw new Error('Maximum 10 filters.');
    const predicates = view.filters.map(f=>{
        const c=column(f.column);
        switch(f.operator){
            case 'null': return `${c} IS NULL`;
            case 'notnull': return `${c} IS NOT NULL`;
            case 'contains': return `LOCATE(${literal(f.value)}, ${c}) > 0`;
            case 'eq': return `${c} = ${literal(f.value)}`;
            case 'gt': return `${c} > ${literal(f.value)}`;
            case 'lt': return `${c} < ${literal(f.value)}`;
            default: throw new Error('Unsupported filter operator.');
        }
    });
    const ordering = [...(view.sort ? [`${column(view.sort)} ${view.descending?'DESC':'ASC'}`] : []), ...metadata.primaryKey.filter(k=>k!==view.sort).map(k=>`${column(k)} ASC`)];
    return {where: predicates.length ? ` WHERE ${predicates.join(' AND ')}` : '', order: ordering.length ? ` ORDER BY ${ordering.join(', ')}` : ''};
}
