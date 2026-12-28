import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { analyzeSql } from './sql-advisor';
import { analyzeWithMetadata, type AdvisorTable } from './metadata-advisor';
import './advisor-dialog.css';

export default function AdvisorDialog({ sql, scope, onClose }: { sql: string; scope: string; onClose: () => void }) {
    const dialog = useRef<HTMLDialogElement>(null);
    const title = useId();
    const [metadata, setMetadata] = useState('');
    const [table, setTable] = useState<AdvisorTable | null>(null);
    const [error, setError] = useState('');
    useEffect(() => { const node = dialog.current; if (node && !node.open) node.showModal(); return () => { if (node?.open) node.close(); }; }, []);
    const result = useMemo(() => table ? analyzeWithMetadata(sql, table) : { ...analyzeSql(sql), metadataApplied: false }, [sql, table]);
    function apply() {
        setTable(null); setError('');
        try {
            if (metadata.length > 100000) throw Error('Metadata exceeds 100,000 characters.');
            const v = JSON.parse(metadata);
            if (!v || typeof v.name !== 'string' || !Array.isArray(v.columns) || !v.columns.every((c: unknown) => typeof c === 'string') || !Array.isArray(v.indexes) || !v.indexes.every((i: AdvisorTable["indexes"][number]) => i && typeof i.name === 'string' && Array.isArray(i.columns) && i.columns.every((c: unknown) => typeof c === 'string') && typeof i.visible === 'boolean' && ['BTREE', 'OTHER'].includes(i.kind))) throw Error('Invalid table metadata.');
            setTable(v as AdvisorTable);
        } catch (e) { setError(e instanceof Error ? e.message : 'Invalid metadata.'); }
    }
    return <dialog ref={dialog} className="hex-sql-advisor" aria-labelledby={title} onCancel={e => { e.preventDefault(); onClose(); }}>
        <header><h2 id={title}>SQL Advisor</h2><button type="button" autoFocus onClick={onClose}>Close</button></header>
        <p>{scope} · Offline snapshot · No SQL executed</p>
        <pre>{sql.slice(0, 4000)}{sql.length > 4000 ? '\n… (preview shortened)' : ''}</pre>
        <p role="status">{result.supported ? `${result.findings.length} findings · ${result.metadataApplied ? 'Supplied metadata applied' : 'Text-only analysis'}` : result.reason}</p>
        {result.supported && !result.findings.length && <p>No supported rules matched. This does not establish safety or performance.</p>}
        <ul>{result.findings.map(f => <li key={`${f.code}-${f.offset}`}><strong>{f.severity === 'warning' ? 'Warning' : 'Suggestion'}</strong> · Character {f.offset + 1}<p>{f.message}</p></li>)}</ul>
        <details><summary>Optional table metadata (manual)</summary><p>Use verified metadata for the current database. No automatic retrieval is performed.</p><textarea aria-label="Table metadata JSON" value={metadata} onChange={e => { setMetadata(e.target.value); setTable(null); setError(''); }} placeholder={'{"name":"employees","columns":["id"],"indexes":[]}'} rows={5}/><button type="button" onClick={apply}>Apply metadata</button>{error && <p role="alert">{error}</p>}</details>
        <footer>Advisory only. Review execution plans and use Smart Query Guardian before running SQL.</footer>
    </dialog>;
}
