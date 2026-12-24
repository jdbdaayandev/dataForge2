import { Button, Select, Checkbox } from '../../components/ui';
import { format } from 'sql-formatter';
import QueryHistory from './QueryHistory';
import { addHistory } from './query-history';
import './query-history.css';
import { useEffect, useRef, useState } from 'react';
import { editor, MarkerSeverity } from 'monaco-editor';
import { parseQueryError, type QueryDiagnostic } from './query-errors';
import { Play, ListStart, Eraser, Square, History, AlignLeft } from 'lucide-react';
import SqlEditor from './SqlEditor';
import '../explorer/connection-dialog.css';
import './sql-completion.css';
import { registerSqlCompletion } from './sql-completion';
import { executeQuery, cancelQuery, type QueryInput, type QueryResult } from './query.service';
import type { QueryTab, WorkspaceTab } from '../workspace/useWorkspace';
import type { Preferences } from '../settings/preferences';
import './query-execution.css';
import './sql-script.css';
import QueryResultPanel from './QueryResultPanel';
import { splitSqlScript } from './sql-script';

export type Run = { script?: Run[]; scriptIndex?: number; status: 'running' | 'success' | 'error'; result?: QueryResult; error?: string; diagnostic?: QueryDiagnostic; source?: { draft: string; startLine: number }; database: string | null; input?: QueryInput };
export function useQueryRuns(tabs: WorkspaceTab[]) {
    const [states, setStates] = useState<Record<string, Run>>({});
    const pending = useRef(new Map<string, string>());
    const stopped = useRef(new Set<string>());
    const live = useRef(new Set<string>());
    live.current = new Set(tabs.filter(t => t.kind === 'query').map(t => t.id));
    useEffect(() => {
        for (const [id, requestId] of pending.current) {
            if (!live.current.has(id)) {
                void cancelQuery(requestId).catch(() => {});
            }
        }
        for (const id of stopped.current) {
            if (!live.current.has(id) && !pending.current.has(id)) stopped.current.delete(id);
        }
        setStates(old => {
            const entries = Object.entries(old).filter(([id]) => live.current.has(id));
            return entries.length === Object.keys(old).length ? old : Object.fromEntries(entries);
        });
    }, [tabs]);
    async function run(id: string, input: QueryInput, source?: Run['source']) {
        if (pending.current.has(id) || !live.current.has(id)) return;
        const requestId = crypto.randomUUID();
        pending.current.set(id, requestId);
        input = { ...input, requestId };
        setStates(old => ({ ...old, [id]: { ...old[id], status: 'running', database: input.database, input } }));
        try {
            const result = await executeQuery(input);
            if (live.current.has(id) && pending.current.get(id) === requestId) setStates(old => ({ ...old, [id]: { status: 'success', result: result.columns.length===0 && result.page && input.page !== 1 && old[id]?.result && old[id].input?.sql===input.sql && old[id].input?.connectionId===input.connectionId && old[id].input?.database===input.database ? {...result,columns:old[id].result!.columns}:result, database: input.database, input } }));
        } catch (error) {
            if (live.current.has(id) && pending.current.get(id) === requestId) setStates(old => ({ ...old, [id]: { status: 'error', error: parseQueryError(error).message, diagnostic: parseQueryError(error), source, database: input.database } }));
        } finally { if (pending.current.get(id) === requestId) { pending.current.delete(id); stopped.current.delete(id); } }
    }
    async function runScript(id: string, input: QueryInput, source: NonNullable<Run['source']>) {
        if (pending.current.has(id) || !live.current.has(id)) return;
        let statements;
        try { statements = splitSqlScript(input.sql); }
        catch (error) { setStates(old => ({...old,[id]:{status:'error',error:String(error),database:input.database}})); return; }
        if (statements.length <= 1) { if (statements.length) await run(id,input,source); return; }
        const results: Run[] = [];
        stopped.current.delete(id);
        for (const statement of statements) {
            if (stopped.current.has(id) || !live.current.has(id)) break;
            const requestId = crypto.randomUUID();
            pending.current.set(id,requestId);
            const statementSource = {...source,startLine:source.startLine+statement.line-1};
            setStates(old => ({...old,[id]:{status:'running',database:input.database,script:[...results],scriptIndex:results.length}}));
            try {
                const result = await executeQuery({...input,sql:statement.sql,requestId,page:undefined,count:false});
                results.push({status:'success',result,database:input.database,source:statementSource});
            } catch (error) {
                const diagnostic = parseQueryError(error);
                results.push({status:'error',error:diagnostic.message,diagnostic,source:statementSource,database:input.database});
                break;
            }
        }
        pending.current.delete(id);
        const wasStopped = stopped.current.delete(id);
        const last = results[results.length-1];
        if (live.current.has(id)) setStates(old => ({...old,[id]:{...(last ?? {status:'error' as const,database:input.database,error:'Script stopped.'}),...(wasStopped ? {status:'error' as const,error:'Script stopped. Verify completed writes.'}:{}),script:[...results],scriptIndex:results.length-1}}));
    }
    async function stop(id: string) {
        const requestId = pending.current.get(id);
        if (!requestId) return;
        stopped.current.add(id);
        try { if (!await cancelQuery(requestId) && pending.current.get(id) === requestId) window.alert('Query is finishing or not yet registered. Try Stop again if still running.'); }
        catch { window.alert('Cancellation request failed. Query may still be running.'); }
    }
    return { states, run, runScript, stop };
}

type Props = { tab: QueryTab; connected: boolean; preferences: Preferences; onChange: (sql: string) => void; runs: ReturnType<typeof useQueryRuns> };
export default function QueryExecutionWorkspace({ tab, connected, preferences, onChange, runs }: Props) {
    const instance = useRef<editor.IStandaloneCodeEditor | null>(null);
    const selectionListener = useRef<{ dispose(): void } | null>(null);
    useEffect(() => () => { selectionListener.current?.dispose(); selectionListener.current = null; }, []);
    const [mounted, setMounted] = useState(0);
    const [timeoutSeconds, setTimeoutSeconds] = useState(60);
    const [historyOpen, setHistoryOpen] = useState(false);
    const [recordHistory, setRecordHistory] = useState(false);
    const [historyError, setHistoryError] = useState('');
    function formatDraft() {
        const ed = instance.current;
        if (!ed || !ed.getValue().trim()) return;
        try {
            const formatted = format(ed.getValue(), { language: 'mysql', tabWidth: preferences.tabSize, keywordCase: 'upper' });
            const model = ed.getModel();
            if (model) { ed.pushUndoStop(); ed.executeEdits('dataforge-format', [{ range: model.getFullModelRange(), text: formatted }]); ed.pushUndoStop(); }
            setHistoryError('');
        } catch { setHistoryError('Unable to format this SQL. The original draft was preserved.'); }
    }
    useEffect(() => {
        const model = instance.current?.getModel();
        if (!model) return;
        const registration = registerSqlCompletion(model.uri.toString(), { connectionId: tab.connectionId, schema: tab.database, connected });
        return () => registration.dispose();
    }, [mounted, tab.id, tab.connectionId, tab.database, connected]);
    const [hasSelection, setHasSelection] = useState(false);
    const [maximized,setMaximized] = useState(false);
    const [split, setSplit] = useState(45);
    const panes = useRef<HTMLDivElement>(null);
    const resize = (value: number) => setSplit(Math.max(20, Math.min(75, value)));
    const state = runs.states[tab.id];
    const [resultIndex,setResultIndex] = useState(-1);
    const shown = state?.script && state.status !== 'running' && resultIndex >= 0 ? state.script[resultIndex] ?? state : state;
    useEffect(() => {
        const model = instance.current?.getModel();
        if (!model) return;
        const d = state?.diagnostic;
        const source = state?.source;
        const line = d?.line && source ? source.startLine + d.line - 1 : 0;
        editor.setModelMarkers(model, 'dataforge-query', state?.status === 'error' && d && source?.draft === tab.sql && line > 0 && line <= model.getLineCount() ? [{severity:MarkerSeverity.Error,message:d.message,startLineNumber:line,endLineNumber:line,startColumn:1,endColumn:model.getLineMaxColumn(line)}] : []);
        return () => { if (!model.isDisposed()) editor.setModelMarkers(model,'dataforge-query',[]); };
    }, [state, tab.sql, mounted]);
    const busy = state?.status === 'running';
    const canRun = connected && !!tab.connectionId && !busy;
    function run(selected: boolean) {
        if (!canRun || !tab.connectionId) return;
        const ed = instance.current;
        const selection = ed?.getSelection();
        const sql = selected ? (selection ? ed?.getModel()?.getValueInRange(selection) ?? '' : '') : ed?.getValue() ?? tab.sql;
        if (!sql.trim()) return;
        if (!window.confirm(`Execute SQL on ${tab.database ?? 'the connection (no default database)'}? SQL may modify or delete data.`)) return;
        setResultIndex(-1);
        if (recordHistory) {
            try { addHistory({ id: crypto.randomUUID(), sql, connectionId: tab.connectionId, database: tab.database, at: Date.now() }); setHistoryError(''); }
            catch { setHistoryError('Query history could not be saved.'); }
        }
        void runs.runScript(tab.id, { connectionId: tab.connectionId, database: tab.database, sql, page: 1, limit: 1000, timeoutSeconds }, {draft: ed?.getValue() ?? tab.sql, startLine: (selected ? selection?.startLineNumber ?? 1 : 1)});
    }
    return <>
        <div className="df-execution-toolbar" role="toolbar" aria-label="SQL execution">
            <Button size="compact" variant="outline" type="button" disabled={!canRun || !tab.sql.trim()} onClick={() => run(false)}><Play/>Run</Button>
            <Button size="compact" variant="outline" type="button" disabled={!canRun || !hasSelection} onClick={() => run(true)}><ListStart/>Run Selected</Button>
            <Button size="compact" variant="outline" type="button" disabled={!busy} title="Stop waiting for this query" onClick={() => void runs.stop(tab.id)}><Square/>Stop</Button>
            <Button size="compact" variant="outline" type="button" disabled={busy || !tab.sql} onClick={() => { if (window.confirm('Clear this SQL draft?')) onChange(''); }}><Eraser/>Clear</Button>
            <Button size="compact" variant="outline" type="button" disabled={busy || !tab.sql.trim()} onClick={formatDraft}><AlignLeft/>Format</Button>
            <Button size="compact" variant="outline" type="button" aria-expanded={historyOpen} onClick={() => setHistoryOpen(v => !v)}><History/>History</Button>
            <div className="df-history-record" title="Stores executed SQL locally in plain text"><Checkbox size="compact" label="Record history" checked={recordHistory} onChange={e => setRecordHistory(e.target.checked)}/></div>
            <div className="df-query-timeout"><span>Timeout</span><Select size="compact" label="Query timeout" disabled={busy} value={String(timeoutSeconds)} options={[15,30,60,120,300].map(n=>({value:String(n),label:`${n}s`}))} onChange={v=>setTimeoutSeconds(Number(v))}/></div>
            <span role="status">{busy ? 'Executing…' : connected ? 'Ready' : 'Offline'}</span>
        </div>
        {historyError && <div className="df-history-error" role="alert">{historyError}</div>}
        {historyOpen && <QueryHistory connectionId={tab.connectionId} onClose={() => setHistoryOpen(false)} onRestore={sql => { if (!busy && (!tab.sql.trim() || window.confirm('Replace the current SQL draft?'))) { onChange(sql); setHistoryOpen(false); } }}/>}
        <div className={`df-query-panes${maximized&&state?" df-results-maximized":""}`} ref={panes}>
        <SqlEditor tabId={tab.id} value={tab.sql} onChange={onChange} preferences={preferences} onMount={ed => {
            instance.current = ed;
            setMounted(v => v+1);
            selectionListener.current?.dispose();
            selectionListener.current = ed.onDidChangeCursorSelection(e => setHasSelection(!e.selection.isEmpty()));
            setHasSelection(!(ed.getSelection()?.isEmpty() ?? true));
        }}/>
        {state && <><div className="df-result-splitter" role="separator" aria-label="Resize query results" aria-orientation="horizontal" aria-valuemin={20} aria-valuemax={75} aria-valuenow={split} tabIndex={0} onPointerDown={e => e.currentTarget.setPointerCapture(e.pointerId)} onPointerMove={e => {if (e.currentTarget.hasPointerCapture(e.pointerId) && panes.current) {const rect = panes.current.getBoundingClientRect(); if (rect.height) resize((rect.bottom - e.clientY) / rect.height * 100);}}} onKeyDown={e => {if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {e.preventDefault(); resize(split + (e.key === 'ArrowUp' ? 5 : -5));}}}/>
        <div className="df-execution-output" style={{flexBasis: `${split}%`}}>
            {state.script && <div className="df-script-results" role="group" aria-label="Statement results">{state.script.map((item,i)=><Button size="compact" variant="outline" type="button" key={i} disabled={busy} aria-pressed={resultIndex===i || (resultIndex===-1 && i===state.script!.length-1)} onClick={()=>setResultIndex(i)}>Statement {i+1} · {item.status}</Button>)}{busy && <span>Executing statement {state.script.length+1}…</span>}</div>}
            <QueryResultPanel key={`${tab.id}-${resultIndex}`} state={shown ?? state} onPage={(page,limit,count)=>{if(canRun && state.input && state.result?.page && state.input.connectionId===tab.connectionId && state.input.database===tab.database) void runs.run(tab.id,{...state.input,page,limit,count});}} pageDisabled={!!state.script || !canRun || state.input?.connectionId!==tab.connectionId || state.input?.database!==tab.database} maximized={maximized} onToggleMaximize={()=>setMaximized(v=>!v)}/>

        </div></>}
        </div>
    </>;
}
