import { confirmAction } from '../../components/ui/action-dialog';
import { Button, Input } from '../../components/ui';
import { useEffect, useState } from 'react';
import { readHistory, saveHistory } from './query-history';
export default function QueryHistory({ connectionId, onClose, onRestore }: { connectionId: string | null; onClose: () => void; onRestore: (sql: string) => void }) {
    const [entries, setEntries] = useState(readHistory);
    const [search, setSearch] = useState('');
    const [error, setError] = useState('');
    useEffect(() => { const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', handler); return () => window.removeEventListener('keydown', handler); }, [onClose]);
    const visible = entries.filter(e => e.connectionId === connectionId && `${e.sql} ${e.database ?? ''}`.toLowerCase().includes(search.toLowerCase()));
    function remove(id?: string) {
        const next = readHistory().filter(e => id ? e.id !== id : e.connectionId !== connectionId);
        try { saveHistory(next); setEntries(next); setError(''); } catch { setError('Unable to update history.'); }
    }
    return <section className="df-query-history" aria-label="Query history">
        <header><strong>Query history · Current connection</strong><Button size="compact" variant="outline" onClick={onClose}>Close</Button></header>
        <div className="df-history-actions"><Input size="compact" aria-label="Search history" placeholder="Search SQL or database…" value={search} onChange={e => setSearch(e.target.value)}/><Button size="compact" variant="outline" onClick={async () => { if (await confirmAction('Clear history for this connection?')) remove(); }}>Clear history</Button></div>
        {error && <p role="alert">{error}</p>}
        <div className="df-history-list">{visible.length === 0 && <p>No matching queries.</p>}{visible.map(e => <article key={e.id}><small>{new Date(e.at).toLocaleString()} · {e.database ?? 'No database'}</small><pre>{e.sql}</pre><div><Button size="compact" variant="outline" onClick={() => onRestore(e.sql)}>Load into editor</Button><Button size="compact" variant="outline" onClick={() => remove(e.id)}>Delete</Button></div></article>)}</div>
        <small>History is stored locally in plain text. Loading SQL does not execute it.</small>
    </section>;
}
