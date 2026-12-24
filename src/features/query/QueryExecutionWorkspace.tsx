import { useEffect, useRef, useState } from 'react';
import type { editor } from 'monaco-editor';
import { Play, ListStart, Eraser, Square } from 'lucide-react';
import SqlEditor from './SqlEditor';
import { executeQuery, type QueryInput, type QueryResult } from './query.service';
import type { QueryTab, WorkspaceTab } from '../workspace/useWorkspace';
import type { Preferences } from '../settings/preferences';
import './query-execution.css';
import QueryResultPanel from './QueryResultPanel';

export type Run = { status: 'running' | 'success' | 'error'; result?: QueryResult; error?: string; database: string | null; input?: QueryInput };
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
        setStates(old => ({ ...old, [id]: { ...old[id], status: 'running', database: input.database, input } }));
        try {
            const result = await executeQuery(input);
            if (live.current.has(id)) setStates(old => ({ ...old, [id]: { status: 'success', result: result.columns.length===0 && result.page && input.page !== 1 && old[id]?.result && old[id].input?.sql===input.sql && old[id].input?.connectionId===input.connectionId && old[id].input?.database===input.database ? {...result,columns:old[id].result!.columns}:result, database: input.database, input } }));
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
    const [maximized,setMaximized] = useState(false);
    const [split, setSplit] = useState(45);
    const panes = useRef<HTMLDivElement>(null);
    const resize = (value: number) => setSplit(Math.max(20, Math.min(75, value)));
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
        void runs.run(tab.id, { connectionId: tab.connectionId, database: tab.database, sql, page: 1, limit: 1000 });
    }
    return <>
        <div className="df-execution-toolbar" role="toolbar" aria-label="SQL execution">
            <button type="button" disabled={!canRun || !tab.sql.trim()} onClick={() => run(false)}><Play/>Run</button>
            <button type="button" disabled={!canRun || !hasSelection} onClick={() => run(true)}><ListStart/>Run Selected</button>
            <button type="button" disabled title="Cancellation will be implemented in Phase 6.6"><Square/>Stop</button>
            <button type="button" disabled={busy || !tab.sql} onClick={() => { if (window.confirm('Clear this SQL draft?')) onChange(''); }}><Eraser/>Clear</button>
            <span role="status">{busy ? 'Executing…' : connected ? 'Ready' : 'Offline'}</span>
        </div>
        <div className={`df-query-panes${maximized&&state?" df-results-maximized":""}`} ref={panes}>
        <SqlEditor tabId={tab.id} value={tab.sql} onChange={onChange} preferences={preferences} onMount={ed => {
            instance.current = ed;
            ed.onDidChangeCursorSelection(e => setHasSelection(!e.selection.isEmpty()));
            setHasSelection(!(ed.getSelection()?.isEmpty() ?? true));
        }}/>
        {state && <><div className="df-result-splitter" role="separator" aria-label="Resize query results" aria-orientation="horizontal" aria-valuemin={20} aria-valuemax={75} aria-valuenow={split} tabIndex={0} onPointerDown={e => e.currentTarget.setPointerCapture(e.pointerId)} onPointerMove={e => {if (e.currentTarget.hasPointerCapture(e.pointerId) && panes.current) {const rect = panes.current.getBoundingClientRect(); if (rect.height) resize((rect.bottom - e.clientY) / rect.height * 100);}}} onKeyDown={e => {if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {e.preventDefault(); resize(split + (e.key === 'ArrowUp' ? 5 : -5));}}}/>
        <div className="df-execution-output" style={{flexBasis: `${split}%`}}>
            <QueryResultPanel key={tab.id} state={state} onPage={(page,limit,count)=>{if(canRun && state.input && state.result?.page && state.input.connectionId===tab.connectionId && state.input.database===tab.database) void runs.run(tab.id,{...state.input,page,limit,count});}} pageDisabled={!canRun || state.input?.connectionId!==tab.connectionId || state.input?.database!==tab.database} maximized={maximized} onToggleMaximize={()=>setMaximized(v=>!v)}/>

        </div></>}
        </div>
    </>;
}
