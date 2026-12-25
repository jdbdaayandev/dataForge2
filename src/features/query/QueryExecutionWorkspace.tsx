import { recoveryRequired, setRecoveryRequired, needsRecovery, createRecovery, readActivity, recordActivity, clearActivity } from '../guardian/recovery';
import { environments, readEnvironment, writeEnvironment, policyBlock, type Environment } from '../guardian/environment';
import { analyzeQuery, estimateImpact, type GuardianImpact, type GuardianAssessment } from '../guardian/guardian.service';
import './guardian-warning.css';
import { format } from 'sql-formatter';
import QueryHistory from './QueryHistory';
import { addHistory } from './query-history';
import './query-history.css';
import { useEffect, useRef, useState, useId, type ReactNode } from 'react';
import { editor, MarkerSeverity } from 'monaco-editor';
import { parseQueryError, type QueryDiagnostic } from './query-errors';
import { Play, ListStart, Eraser, Square, History, AlignLeft } from 'lucide-react';
import SqlEditor from './SqlEditor';
import { ConnectionSelect } from '../explorer/ConnectionControls';
import '../explorer/connection-dialog.css';
import './sql-completion.css';
import { registerSqlCompletion } from './sql-completion';
import { executeQuery, cancelQuery, type QueryInput, type QueryResult, type QueryProgress } from './query.service';
import type { QueryTab, WorkspaceTab } from '../workspace/useWorkspace';
import type { Preferences } from '../settings/preferences';
import './query-execution.css';
import './sql-script.css';
import QueryResultPanel from './QueryResultPanel';
import { splitSqlScript } from './sql-script';
import { RESULT_LIMITS, loadResultLimit, saveResultLimit } from './result-limit';

export type Run = { startedAt?: number; cancelling?: boolean; cancelNotice?: string; progress?: QueryProgress; script?: Run[]; scriptIndex?: number; status: 'running' | 'success' | 'error'; result?: QueryResult; error?: string; diagnostic?: QueryDiagnostic; source?: { draft: string; startLine: number }; database: string | null; input?: QueryInput };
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
        setStates(old => ({ ...old, [id]: { ...old[id], status: 'running', startedAt: performance.now(), cancelling: false, cancelNotice: undefined, progress: undefined, database: input.database, input } }));
        try {
            const assessment = await analyzeQuery(input.sql);
            const blocked = policyBlock(readEnvironment(input.connectionId), assessment);
            if (blocked) throw new Error(blocked);
            if (!source && assessment.requiresConfirmation) throw new Error("Run this query explicitly through Guardian before repeating it.");
            if (stopped.current.has(id) || !live.current.has(id)) throw new Error("Query stopped before execution.");
            const result = await executeQuery(input, progress => {
                if (live.current.has(id) && pending.current.get(id) === requestId && !stopped.current.has(id)) {
                    setStates(old => ({ ...old, [id]: { ...old[id], progress } }));
                }
            });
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
        try {
            if (readEnvironment(input.connectionId) === 'production') throw new Error('Production policy blocks multi-statement scripts.');
        } catch (error) { setStates(old => ({...old,[id]:{status:'error',error:String(error),database:input.database}})); return; }
        const results: Run[] = [];
        stopped.current.delete(id);
        for (const statement of statements) {
            if (stopped.current.has(id) || !live.current.has(id)) break;
            const requestId = crypto.randomUUID();
            pending.current.set(id,requestId);
            const statementSource = {...source,startLine:source.startLine+statement.line-1};
            setStates(old => ({...old,[id]:{status:'running',startedAt:performance.now(),database:input.database,script:[...results],scriptIndex:results.length}}));
            try {
                const assessment = await analyzeQuery(statement.sql);
                const blocked = policyBlock(readEnvironment(input.connectionId), assessment);
                if (blocked) throw new Error(blocked);
                if (stopped.current.has(id) || !live.current.has(id)) throw new Error("Script stopped before execution.");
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
        if (stopped.current.has(id)) return;
        stopped.current.add(id);
        const current = () => pending.current.get(id) === requestId && live.current.has(id);
        setStates(old => ({...old,[id]:{...old[id],cancelling:true,cancelNotice:undefined}}));
        try {
            // Registration can race the first cancellation request.
            for (let attempt = 0; attempt < 5 && current(); attempt++) {
                if (await cancelQuery(requestId)) return;
                if (attempt < 4) await new Promise<void>(resolve => setTimeout(resolve, 100));
            }
            if (current()) {
                stopped.current.delete(id);
                setStates(old => ({...old,[id]:{...old[id],cancelling:false,cancelNotice:'Stop not acknowledged. Query may still be running; retry Stop.'}}));
            }
        } catch {
            if (current()) {
                stopped.current.delete(id);
                setStates(old => ({...old,[id]:{...old[id],cancelling:false,cancelNotice:'Cancellation failed. Query may still be running; retry Stop.'}}));
            }
        }
    }
    function clear(id: string) { if (!pending.current.has(id)) setStates(old => { const next = {...old}; delete next[id]; return next; }); }
    return { states, run, runScript, stop, clear };
}

type Props = { tab: QueryTab; connected: boolean; preferences: Preferences; onChange: (sql: string) => void; runs: ReturnType<typeof useQueryRuns>; contextControls: (locked: boolean) => ReactNode };
export default function QueryExecutionWorkspace({ tab, connected, preferences, onChange, runs, contextControls }: Props) {
    const instance = useRef<editor.IStandaloneCodeEditor | null>(null);
    const selectionListener = useRef<{ dispose(): void } | null>(null);
    useEffect(() => () => { selectionListener.current?.dispose(); selectionListener.current = null; }, []);
    const [mounted, setMounted] = useState(0);
    const [timeoutSeconds, setTimeoutSeconds] = useState(60);
    const timeoutId = useId();
    const [resultLimit, setResultLimit] = useState(loadResultLimit);
    useEffect(() => {
        const sync = () => setResultLimit(loadResultLimit());
        window.addEventListener("hexora:result-limit", sync);
        return () => window.removeEventListener("hexora:result-limit", sync);
    }, []);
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
    const [checking, setChecking] = useState(false);
    const [warning, setWarning] = useState<{ input: QueryInput; source: NonNullable<Run['source']>; assessment: GuardianAssessment; impact?: GuardianImpact; impactError?: string } | null>(null);
    const guardLock = useRef(false);
    const [recoveryPath, setRecoveryPath] = useState('');
    const [recoveryBusy, setRecoveryBusy] = useState(false);
    const recoveryLock = useRef(false);
    const [recoveryError, setRecoveryError] = useState('');
    const [recoveryAck, setRecoveryAck] = useState(false);
    const [guardianSettings, setGuardianSettings] = useState(false);
    const [requireRecovery, setRequireRecovery] = useState(() => { try { return recoveryRequired(); } catch { return true; } });
    const [activityVersion, refreshActivity] = useState(0);
    const activity = guardianSettings ? (() => { try { return readActivity(); } catch { return []; } })() : [];
    void activityVersion;
    async function backupWarning() {
        if (!warning || !warning.input.database || recoveryLock.current) return;
        recoveryLock.current = true;
        setRecoveryBusy(true); setRecoveryError(''); setRecoveryPath(''); setRecoveryAck(false);
        try {
            const path = await createRecovery(warning.input.connectionId, warning.input.database);
            if (active.current) setRecoveryPath(path);
            recordActivity(warning.assessment, 'backup-completed');
        } catch (error) { if (active.current) setRecoveryError(String(error)); recordActivity(warning.assessment, 'backup-failed'); }
        finally { recoveryLock.current = false; if (active.current) setRecoveryBusy(false); }
    }
    const [, refreshEnvironment] = useState(0);
    let environment: Environment | 'unavailable' = 'unavailable';
    try { if (tab.connectionId) environment = readEnvironment(tab.connectionId); } catch { /* fail closed */ }
    function changeEnvironment(value: Environment) {
        if (!tab.connectionId || busy || guardLock.current) return;
        try {
            if (readEnvironment(tab.connectionId) === 'production' && value !== 'production' && !window.confirm('Remove production protection for this connection?')) return;
            writeEnvironment(tab.connectionId, value);
            refreshEnvironment(n => n + 1);
        } catch (error) { setHistoryError(String(error)); }
    }
    const guardDialog = useRef<HTMLDialogElement>(null);
    const active = useRef(true);
    const context = useRef({ id: tab.id, connectionId: tab.connectionId, database: tab.database, connected });
    context.current = { id: tab.id, connectionId: tab.connectionId, database: tab.database, connected };
    useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
    useEffect(() => { if (warning && guardDialog.current && !guardDialog.current.open) guardDialog.current.showModal(); }, [warning]);
    const canRun = connected && !!tab.connectionId && !busy && !checking && !warning && environment !== 'unavailable';
    function dismissWarning() { if (recoveryLock.current) return; setWarning(null); guardLock.current = false; }
    function cancelWarning() { if (recoveryLock.current) return; if (warning) recordActivity(warning.assessment, 'cancelled'); dismissWarning(); }
    function approveWarning() {
        if (!warning || !guardLock.current || recoveryLock.current) return;
        try { if (needsRecovery(warning.assessment) && ((recoveryRequired() && !recoveryPath) || !recoveryAck)) return; }
        catch { setRecoveryError('Recovery settings unavailable. Execution blocked.'); return; }
        const { input, source } = warning;
        try {
            const blocked = policyBlock(readEnvironment(input.connectionId), warning.assessment);
            if (blocked) { dismissWarning(); setHistoryError(blocked); return; }
        } catch (error) { dismissWarning(); setHistoryError(String(error)); return; }
        dismissWarning();
        const current = context.current;
        if (!active.current || !current.connected || current.id !== tab.id || current.connectionId !== input.connectionId || current.database !== input.database || busy) return;
        setResultIndex(-1);
        if (recordHistory) {
            try { addHistory({ id: crypto.randomUUID(), sql: input.sql, connectionId: input.connectionId, database: input.database, at: Date.now() }); setHistoryError(''); }
            catch { setHistoryError('Query history could not be saved.'); }
        }
        recordActivity(warning.assessment, recoveryPath ? "approved-with-backup" : "approved");
        void runs.runScript(tab.id, input, source);
    }
    async function run(selected: boolean) {
        if (!canRun || !tab.connectionId || guardLock.current) return;
        const ed = instance.current;
        const selection = ed?.getSelection();
        const sql = selected ? (selection ? ed?.getModel()?.getValueInRange(selection) ?? '' : '') : ed?.getValue() ?? tab.sql;
        if (!sql.trim()) return;
        if (resultLimit >= 50000 && !window.confirm(`Allow up to ${resultLimit.toLocaleString()} rows per statement? Large results may use substantial memory. Simple pageable queries still use server pages.`)) return;
        const input: QueryInput = { connectionId: tab.connectionId, database: tab.database, sql, page: 1, limit: 1000, resultLimit, timeoutSeconds };
        const source = { draft: ed?.getValue() ?? tab.sql, startLine: selected ? selection?.startLineNumber ?? 1 : 1 };
        guardLock.current = true;
        setChecking(true);
        try {
            const assessment = await analyzeQuery(sql);
            const current = context.current;
            if (!active.current || current.id !== tab.id || !current.connected || current.connectionId !== input.connectionId || current.database !== input.database) { guardLock.current = false; return; }
            const blocked = policyBlock(readEnvironment(input.connectionId), assessment);
            if (blocked) { recordActivity(assessment, "policy-blocked"); guardLock.current = false; setHistoryError(blocked); return; }
            if (!assessment.requiresConfirmation && assessment.risk === 'low') {
                guardLock.current = false;
                setResultIndex(-1);
                if (recordHistory) {
                    try { addHistory({ id: crypto.randomUUID(), sql: input.sql, connectionId: input.connectionId, database: input.database, at: Date.now() }); setHistoryError(''); }
                    catch { setHistoryError('Query history could not be saved.'); }
                }
                recordActivity(assessment, 'low-risk-run');
                void runs.runScript(tab.id, input, source);
                return;
            }
            let impact: GuardianImpact | undefined;
            let impactError: string | undefined;
            if (assessment.statementKind === 'UPDATE' || assessment.statementKind === 'DELETE') {
                try { impact = await estimateImpact(input); } catch (error) { impactError = String(error); }
            }
            const latest = context.current;
            if (!active.current || !latest.connected || latest.id !== tab.id || latest.connectionId !== input.connectionId || latest.database !== input.database) { guardLock.current = false; return; }
            setRecoveryPath(''); setRecoveryError(''); setRecoveryAck(false);
            try { setRequireRecovery(recoveryRequired()); } catch { setRequireRecovery(true); }
            setWarning({ input, source, assessment, impact, impactError });
        } catch (error) {
            guardLock.current = false;
            if (active.current) setHistoryError(`Guardian analysis failed. SQL was not executed: ${String(error)}`);
        } finally { if (active.current) setChecking(false); }
    }
    return <>
        {warning && <dialog ref={guardDialog} className="hex-guardian-warning" aria-labelledby="hex-guardian-title" onCancel={e => { e.preventDefault(); cancelWarning(); }}>
            <h2 id="hex-guardian-title">Smart Query Guardian — {warning.assessment.risk.toUpperCase()}</h2>
            <p>Risk score: {warning.assessment.score}/100 (advisory)</p>
            <progress max={100} value={warning.assessment.score} aria-label="Query risk score" />
            {warning.impact && <section><p>Table: {warning.impact.table} · {warning.impact.scope}</p><p>Estimated rows: {warning.impact.estimatedRows ?? 'Unavailable'}</p><p>{warning.impact.note}</p></section>}
            {warning.impactError && <p>Impact estimate unavailable: {warning.impactError}</p>}
            <p>Connection environment: {environment}</p>
            <p>Target database: {warning.input.database ?? '(no default database)'}</p>
            <p>Review this SQL before execution. Changes may be irreversible.</p>
            <pre>{warning.input.sql}</pre>
            <ul>{warning.assessment.reasons.map((reason, i) => <li key={i}>{reason}</li>)}</ul>
            {!warning.assessment.analysisComplete && <p>Analysis is advisory and cannot certify this SQL as safe.</p>}
            {needsRecovery(warning.assessment) && <section className="hex-recovery-panel">
                <strong>Recovery checkpoint</strong>
                <p>Back up visible tables and schema objects in the selected database. Other databases, hidden objects and concurrent changes may not be covered. Restore is not verified.</p>
                <button type="button" disabled={recoveryBusy || !warning.input.database || !!recoveryPath} onClick={() => void backupWarning()}>{recoveryBusy ? 'Creating backup…' : 'Create recovery backup'}</button>
                {recoveryPath && <p className="hex-recovery-path">Backup completed: {recoveryPath}</p>}
                {recoveryError && <p role="alert">{recoveryError}</p>}
                <label><input type="checkbox" checked={recoveryAck} disabled={recoveryBusy || (requireRecovery && !recoveryPath)} onChange={e=>setRecoveryAck(e.target.checked)}/> I understand this is not a guaranteed rollback.</label>
            </section>}
            <footer><button type="button" autoFocus disabled={recoveryBusy} onClick={cancelWarning}>Cancel</button><button type="button" disabled={recoveryBusy || (needsRecovery(warning.assessment) && (!recoveryAck || (requireRecovery && !recoveryPath)))} className="hex-guardian-apply" onClick={approveWarning}>Execute Anyway</button></footer>
        </dialog>}
        <div className="df-query-header hex-query-context">
            {contextControls(busy || checking || !!warning)}
            <div className="df-query-timeout hex-query-environment"><label htmlFor={`${timeoutId}-environment`}>Environment</label><ConnectionSelect<string> id={`${timeoutId}-environment`} label="Connection environment" disabled={busy || checking || !!warning || environment === 'unavailable'} value={environment} options={environments.map(v=>({value:v,label:v[0].toUpperCase()+v.slice(1)}))} onChange={v=>{if(environments.includes(v as Environment)) changeEnvironment(v as Environment);}}/></div>
            <button type="button" disabled={busy || checking || !!warning} onClick={()=>{setGuardianSettings(v=>!v); refreshActivity(n=>n+1);}}>Guardian</button>
            {environment === 'production' && <strong className="hex-production-label">PRODUCTION · Restricted</strong>}
        </div>
        <div className="df-execution-toolbar" role="toolbar" aria-label="SQL execution">
            <button type="button" disabled={!canRun || !tab.sql.trim()} onClick={() => run(false)}><Play/>Run</button>
            <button type="button" disabled={!canRun || !hasSelection} onClick={() => run(true)}><ListStart/>Run Selected</button>
            <button type="button" disabled={!busy || state?.cancelling} title="Request local query cancellation" onClick={() => void runs.stop(tab.id)}><Square/>{state?.cancelling ? 'Stopping…' : 'Stop'}</button>
            <button type="button" disabled={busy || !tab.sql} onClick={() => { if (window.confirm('Clear this SQL draft?')) onChange(''); }}><Eraser/>Clear</button>
            <button type="button" disabled={busy || !tab.sql.trim()} onClick={formatDraft}><AlignLeft/>Format</button>
            <button type="button" aria-expanded={historyOpen} onClick={() => setHistoryOpen(v => !v)}><History/>History</button>
            <label className="df-history-record" title="Stores executed SQL locally in plain text"><input type="checkbox" checked={recordHistory} onChange={e => setRecordHistory(e.target.checked)}/>Record history</label>
            <div className="df-query-timeout hex-query-timeout"><label htmlFor={timeoutId}>Timeout</label><ConnectionSelect<string> id={timeoutId} label="Query timeout" disabled={busy} value={String(timeoutSeconds)} options={[15,30,60,120,300].map(n=>({value:String(n),label:`${n}s`}))} onChange={v=>setTimeoutSeconds(Number(v))}/></div>
            <div className="df-query-timeout hex-query-timeout" title="Maximum rows returned for non-pageable SQL; independent of rows per page"><label htmlFor={`${timeoutId}-result-limit`}>Max rows</label><ConnectionSelect<string> id={`${timeoutId}-result-limit`} label="Max rows" disabled={busy || checking || !!warning} value={String(resultLimit)} options={RESULT_LIMITS.map(n=>({value:String(n),label:n.toLocaleString()}))} onChange={v=>{try { saveResultLimit(Number(v)); } catch(error) { setHistoryError(String(error)); }}}/></div>
            <span role="status">{checking ? 'Analyzing SQL…' : busy ? state?.progress ? `Receiving ${state.progress.received.toLocaleString()} rows…` : 'Executing…' : connected ? 'Ready' : 'Offline'}</span>
        </div>
        {guardianSettings && <section className="hex-guardian-settings">
            <strong>Guardian settings &amp; activity</strong>
            <label><input type="checkbox" checked={requireRecovery} disabled={busy || checking || !!warning} onChange={e=>{const value=e.target.checked; if(!value && !window.confirm('Allow high-risk queries without a recovery backup?')) return; try {setRecoveryRequired(value);setRequireRecovery(value);} catch(error){setHistoryError(String(error));}}}/> Require recovery backup for high, critical and unknown risk</label>
            <div><button type="button" onClick={()=>refreshActivity(n=>n+1)}>Refresh</button> <button type="button" onClick={()=>{if(window.confirm('Clear local Guardian activity?')) {try {clearActivity();refreshActivity(n=>n+1);}catch(error){setHistoryError(String(error));}}}}>Clear activity</button></div>
            <p>Local decision history (up to 200 entries). Approval is not proof of execution.</p>
            <div className="hex-guardian-activity">{activity.length ? activity.map((a,i)=><div key={i}>{new Date(a.at).toLocaleString()} · {a.kind} · {a.risk} · {a.decision}</div>) : 'No activity recorded.'}</div>
        </section>}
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
            {state.script && <div className="df-script-results" role="group" aria-label="Statement results">{state.script.map((item,i)=><button type="button" key={i} disabled={busy} aria-pressed={resultIndex===i || (resultIndex===-1 && i===state.script!.length-1)} onClick={()=>setResultIndex(i)}>Statement {i+1} · {item.status}</button>)}{busy && <span>Executing statement {state.script.length+1}…</span>}</div>}
            <QueryResultPanel key={`${tab.id}-${resultIndex}`} state={shown ?? state} onPage={(page,limit,count)=>{if(canRun && state.input && state.result?.page && state.input.connectionId===tab.connectionId && state.input.database===tab.database) void runs.run(tab.id,{...state.input,page,limit,count});}} pageDisabled={!!state.script || !canRun || state.input?.connectionId!==tab.connectionId || state.input?.database!==tab.database} maximized={maximized} onToggleMaximize={()=>setMaximized(v=>!v)}/>

        </div></>}
        </div>
    </>;
}
