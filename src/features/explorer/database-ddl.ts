export type DatabaseAction = 'create' | 'alter' | 'drop';
export const protectedDatabase = (name: string) => ['mysql','information_schema','performance_schema','sys'].includes(name.toLowerCase());
export function databaseSql(action: DatabaseAction, name: string, charset: string, collation: string): string {
    if (!name || name !== name.trim() || Array.from(name).length > 64 || /[\x00-\x1f;./\\]/.test(name) || protectedDatabase(name)) throw new Error('Invalid or protected database name.');
    const identifier = '`' + name.replace(/`/g, '``') + '`';
    if (action === 'drop') return `DROP DATABASE ${identifier}`;
    if (!/^[a-zA-Z0-9_]+$/.test(charset) || (collation && !/^[a-zA-Z0-9_]+$/.test(collation))) throw new Error('Select a valid character set and collation.');
    return `${action === 'create' ? 'CREATE' : 'ALTER'} DATABASE ${identifier} CHARACTER SET ${charset}${collation ? ` COLLATE ${collation}` : ''}`;
}
