export type ManagedObjectKind = 'procedure' | 'function' | 'trigger' | 'event' | 'view';
export interface ObjectIdentity {
    database: string;
    name: string;
    kind: ManagedObjectKind;
}
export function validObjectIdentifier(value: string): boolean {
    return typeof value === 'string' && !!value.trim() && Array.from(value).length <= 64 && !/[\x00-\x1f\x7f-\x9f]/.test(value);
}
export function quoteObjectIdentifier(value: string): string {
    return '`' + value.replace(/`/g, '``') + '`';
}
export function validateObjectIdentity(value: ObjectIdentity): void {
    if (!validObjectIdentifier(value.database) || !validObjectIdentifier(value.name)) throw new Error('Invalid database or object identifier');
    if (!['procedure', 'function', 'trigger', 'event', 'view'].includes(value.kind)) throw new Error('Unsupported object kind');
}
export function verifyObjectDefinition(request: ObjectIdentity, result: ObjectIdentity & {ddl: string}): void {
    if (!result || request.database !== result.database || request.name !== result.name || request.kind !== result.kind) throw new Error('Object definition does not match the requested target');
    if (typeof result.ddl !== 'string' || !result.ddl.trim()) throw new Error('Object definition is unavailable');
}
