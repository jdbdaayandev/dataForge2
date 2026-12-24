export type HistoryEntry = { id: string; sql: string; connectionId: string; database: string | null; at: number };
const KEY = 'dataforge.query.history.v1';
export function readHistory(): HistoryEntry[] {
    try {
        const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
        if (!Array.isArray(raw)) return [];
        return raw.filter((v): v is HistoryEntry => !!v && typeof v.id === 'string' && typeof v.sql === 'string' && typeof v.connectionId === 'string' && (v.database === null || typeof v.database === 'string') && typeof v.at === 'number').slice(0, 100);
    } catch { return []; }
}
export function saveHistory(entries: HistoryEntry[]) {
    localStorage.setItem(KEY, JSON.stringify(entries.slice(0, 100)));
}
export function addHistory(entry: HistoryEntry) {
    if (entry.sql.length > 20000) throw new Error('SQL exceeds history size limit.');
    saveHistory([entry, ...readHistory()].slice(0, 100));
}
