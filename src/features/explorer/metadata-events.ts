export type MetadataChange = { connectionId: string; scope: 'databases' | 'objects' | 'data'; sourceTabId?: string };
const eventName = 'hexora:metadata-changed';

/** Classify successful DDL only. Refresh all loaded object lists on the affected
 * connection because SQL may reference a schema other than the default. */
export function metadataScope(sql: string): MetadataChange['scope'] | null {
    const statement = sql.replace(/^(?:\s+|\/\*[\s\S]*?\*\/|#[^\r\n]*(?:\r?\n|$)|--(?=\s)[^\r\n]*(?:\r?\n|$))+/g, '');
    if (/^(?:CREATE|ALTER|DROP)\s+(?:DATABASE|SCHEMA)\b/i.test(statement)) return 'databases';
    if (/^(?:CREATE|ALTER|DROP|RENAME|TRUNCATE)\b/i.test(statement)) return 'objects';
    if (/^(?:INSERT|UPDATE|DELETE|REPLACE|LOAD|COMMIT)\b/i.test(statement)) return 'data';
    if (/^(?:CALL|WITH|EXECUTE|ROLLBACK|REPAIR|OPTIMIZE|ANALYZE)\b/i.test(statement) || /^\/\*(?:!|M!)/i.test(sql.trim())) return 'objects';
    return null;
}
export function publishMetadataChange(connectionId: string, sql: string): void {
    const scope = metadataScope(sql);
    if (scope) publishDatabaseChange(connectionId, scope);

}
export function publishDatabaseChange(connectionId: string, scope: MetadataChange['scope'], sourceTabId?: string): void {
    window.dispatchEvent(new CustomEvent<MetadataChange>(eventName, { detail: { connectionId, scope, sourceTabId } }));
}
export function subscribeMetadataChange(listener: (change: MetadataChange) => void): () => void {
    const handler = (event: Event) => listener((event as CustomEvent<MetadataChange>).detail);
    window.addEventListener(eventName, handler);
    return () => window.removeEventListener(eventName, handler);
}
