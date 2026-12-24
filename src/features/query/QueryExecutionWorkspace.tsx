import { useEffect, useRef, useState } from 'react';
import type { editor } from 'monaco-editor';
import { Play, ListStart, Eraser, Square } from 'lucide-react';
import SqlEditor from './SqlEditor';
import { executeQuery, type QueryInput, type QueryResult } from './query.service';
import type { QueryTab, WorkspaceTab } from '../workspace/useWorkspace';
import type { Preferences } from '../settings/preferences';
import './query-execution.css';

type Run = { status: 'running' | 'success' | 'error'; result?: QueryResult; error?: string; database: string | null };
export function useQueryRuns(tabs: WorkspaceTab[]) {
    const [states, setStates] = useState<Record<string, Run>>({});
    const pending = useRef(new Set<string>());
    const live = useRef(new Set<string>());
    live.current = new Set(tabs.filter(t => t.kind === 'query').map(t => t.id));
    useEffect(() => {
        setStates(old => {
            const entries = Object.entries(old).filter(([id]) => live.current.has(id));
            return entries.length === Object.keys(old).length ? old : Object.fromEntries(entries);
        });
    }, [tabs]);
    async function run(id: string, input: QueryInput) {
        if (pending.current.has(id) || !live.current.has(id)) return;
        pending.current.add(id);
        setStates(old => ({ ...old, [id]: { status: 'running', database: input.database } }));
        try {
            const result = await executeQuery(input);
            if (live.current.has(id)) setStates(old => ({ ...old, [id]: { status: 'success', result, database: input.database } }));
        } catch (error) {
            if (live.current.has(id)) setStates(old => ({ ...old, [id]: { status: 'error', error: typeof error === 'string' ? error : error instanceof Error ? error.message : 'Query execution failed.', database: input.database } }));
        } finally { pending.current.delete(id); }
    }
    return { states, run };
}

type Props = { tab: QueryTab; connected: boolean; preferences: Preferences; onChange: (sql: string) => void; runs: ReturnType<typeof useQueryRuns> };
export default function QueryExecutionWorkspace({ tab, connected, preferences, onChange, runs }: Props) {
    const instance = useRef<editor.IStandaloneCodeEditor | null>(null);
    const [hasSelection, setHasSelection] = useState(false);
    const state = runs.states[tab.id];
    const busy = state?.status === 'running';
    const canRun = connected && !!tab.connectionId && !busy;
    function run(selected: boolean) {
        if (!canRun || !tab.connectionId) return;
        const ed = instance.current;
        const selection = ed?.getSelection();
        const sql = selected ? (selection ? ed?.getModel()?.getValueInRange(selection) ?? '' : '') : ed?.getValue() ?? tab.sql;
        if (!sql.trim()) return;
        if (!window.confirm(`Execute SQL on ${tab.database ?? 'the connection (no default database)'}? SQL may modify or delete data.`)) return;
        void runs.run(tab.id, { connectionId: tab.connectionId, database: tab.database, sql });
    }
    return <>
        <div className="df-execution-toolbar" role="toolbar" aria-label="SQL execution">
            <button type="button" disabled={!canRun || !tab.sql.trim()} onClick={() => run(false)}><Play/>Run</button>
            <button type="button" disabled={!canRun || !hasSelection} onClick={() => run(true)}><ListStart/>Run Selected</button>
            <button type="button" disabled title="Cancellation will be implemented in Phase 6.6"><Square/>Stop</button>
            <button type="button" disabled={busy || !tab.sql} onClick={() => { if (window.confirm('Clear this SQL draft?')) onChange(''); }}><Eraser/>Clear</button>
            <span role="status">{busy ? 'Executing…' : connected ? 'Ready' : 'Offline'}</span>
        </div>
        <SqlEditor tabId={tab.id} value={tab.sql} onChange={onChange} preferences={preferences} onMount={ed => {
            instance.current = ed;
            ed.onDidChangeCursorSelection(e => setHasSelection(!e.selection.isEmpty()));
            setHasSelection(!(ed.getSelection()?.isEmpty() ?? true));
        }}/>
        {state && <div className="df-execution-output" aria-live="polite">
            <div>Database: {state.database ?? '(none)'}</div>
            {state.status === 'running' && <div>Executing SQL…</div>}
            {state.status === 'error' && <div role="alert">{state.error}</div>}
            {state.result && <><div>Completed in {state.result.elapsedMs} ms · {state.result.rows.length} returned · {state.result.affectedRows} affected{state.result.truncated ? ' · Truncated' : ''}</div>
                {state.result.columns.length > 0 && <div className="df-execution-preview"><table><thead><tr>{state.result.columns.map((c,i) => <th key={i}>{c.name}</th>)}</tr></thead><tbody>{state.result.rows.slice(0,20).map((row,i) => <tr key={i}>{row.map((cell,j) => <td key={j}>{cell.kind === 'null' ? 'NULL' : cell.kind === 'hex' ? `0x${cell.value.slice(0,256)}` : cell.value.slice(0,256)}</td>)}</tr>)}</tbody></table></div>}
                {state.result.rows.length > 20 && <div>Preview: first 20 rows. Full result grid follows in Phase 6.4.</div>}
            </>}
        </div>}
    </>;
}
