import AdvisorDialog from '../sql-advisor/AdvisorDialog';
import { useLayoutDimension } from "../../hooks/useLayoutDimension";
import { matchEditorAction } from '../../commands/editor-shortcuts';
import { confirmAction } from '../../components/ui/action-dialog';
import { planRecovery } from '../guardian/recovery-plan';
import { createRecovery, readActivity, recordActivity, clearActivity } from '../guardian/recovery';
import { environments, readEnvironment, writeEnvironment, policyBlock, type Environment } from '../guardian/environment';
import { analyzeQuery, estimateImpact, type GuardianImpact, type GuardianAssessment } from '../guardian/guardian.service';
import './guardian-warning.css';
import { format } from 'sql-formatter';
import QueryHistory from './QueryHistory';
import { addHistory } from './query-history';
import './query-history.css';
import { useEffect, useRef, useState, useId, type ReactNode } from 'react';
import { editor, MarkerSeverity } from 'monaco-editor';
import { Play, ListStart, Eraser, Square, History, AlignLeft } from 'lucide-react';
import SqlEditor from './SqlEditor';
import { ConnectionSelect } from '../explorer/ConnectionControls';
import '../explorer/connection-dialog.css';
import './sql-completion.css';
import { registerSqlCompletion } from './sql-completion';
import type { QueryInput } from './query.service';
import type { QueryTab } from '../workspace/useWorkspace';
import type { Preferences } from '../settings/preferences';
import './query-execution.css';
import './sql-script.css';
import QueryResultPanel from './QueryResultPanel';
import { RESULT_LIMITS, loadResultLimit, saveResultLimit } from './result-limit';

import type { Run, useQueryRuns } from './useQueryRuns';
export type { Run } from './useQueryRuns';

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
    const [advisor, setAdvisor] = useState<{sql:string; scope:string; tabId:string} | null>(null);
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
    const [split, setSplit] = useLayoutDimension("query-result-percent", 45, 20, 75);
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
    const recoveryPlan = warning ? planRecovery(warning.input.sql, warning.input.database) : null;
    const [guardianSettings, setGuardianSettings] = useState(false);
    const [activityVersion, refreshActivity] = useState(0);
    const activity = guardianSettings ? (() => { try { return readActivity(); } catch { return []; } })() : [];
    void activityVersion;
    async function backupWarning() {
        if (!warning || !recoveryPlan || recoveryLock.current) return;
        recoveryLock.current = true;
        setRecoveryBusy(true); setRecoveryError(''); setRecoveryPath('');
        try {
            const path = await createRecovery(warning.input.connectionId, recoveryPlan);
            if (active.current) setRecoveryPath(path);
            recordActivity(warning.assessment, 'backup-completed');
        } catch (error) { if (active.current) setRecoveryError(String(error)); recordActivity(warning.assessment, 'backup-failed'); }
        finally { recoveryLock.current = false; if (active.current) setRecoveryBusy(false); }
    }
    const [, refreshEnvironment] = useState(0);
    let environment: Environment | 'unavailable' = 'unavailable';
    try { if (tab.connectionId) environment = readEnvironment(tab.connectionId); } catch { /* fail closed */ }
    async function changeEnvironment(value: Environment) {
        if (!tab.connectionId || busy || guardLock.current) return;
        try {
            if (readEnvironment(tab.connectionId) === 'production' && value !== 'production' && !await confirmAction('Remove production protection for this connection?')) return;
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
            setRecoveryPath(''); setRecoveryError('');
            setWarning({ input, source, assessment, impact, impactError });
        } catch (error) {
            guardLock.current = false;
            if (active.current) setHistoryError(`Guardian analysis failed. SQL was not executed: ${String(error)}`);
        } finally { if (active.current) setChecking(false); }
    }
    useEffect(() => {
        const handle = (event: KeyboardEvent) => {
            const node = instance.current?.getDomNode();
            if (!node || !(event.target instanceof Node) || !node.contains(event.target) || !instance.current?.hasTextFocus()) return;
            if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || warning || document.querySelector('dialog[open], [aria-modal="true"]')) return;
            const action = matchEditorAction(event);
            if (!action) return;
            event.preventDefault(); event.stopPropagation();
            if (event.repeat) return;
            if (action === 'run' && canRun && tab.sql.trim()) void run(false);
            if (action === 'selection' && canRun && hasSelection) void run(true);
            if (action === 'format' && !busy && !checking && tab.sql.trim()) formatDraft();
            if (action === 'stop' && busy && !state?.cancelling) void runs.stop(tab.id);
        };
        window.addEventListener('keydown', handle, true);
        return () => window.removeEventListener('keydown', handle, true);
    });
    return <>
        {advisor && advisor.tabId === tab.id && !warning && <AdvisorDialog sql={advisor.sql} scope={advisor.scope} onClose={() => setAdvisor(null)}/>}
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
            <section className="hex-recovery-panel">
                <strong>Recovery backup <span className="hex-recovery-optional">Optional</span></strong>
                {recoveryPlan ? <><p>{recoveryPlan.note}</p><p className="hex-recovery-target">{recoveryPlan.tables ? recoveryPlan.tables.map(t => `${recoveryPlan.database}.${t}`).join(', ') : recoveryPlan.database + ' · database scope'}</p>
                <button type="button" disabled={recoveryBusy || !!recoveryPath} onClick={() => void backupWarning()}>{recoveryBusy ? 'Creating backup…' : recoveryPath ? 'Backup created' : 'Create backup'}</button></> : <p>No reliable backup scope available.</p>}
                {recoveryPath && <p className="hex-recovery-path">Saved: {recoveryPath}</p>}
                {recoveryError && <p role="alert">Backup failed: {recoveryError}. Retry or explicitly execute without backup.</p>}
                <p>Local SQL archive; restore is not verified.</p>
            </section>
            <footer><button type="button" autoFocus disabled={recoveryBusy} onClick={cancelWarning}>Cancel</button><button type="button" disabled={recoveryBusy} className="hex-guardian-apply" onClick={approveWarning}>{recoveryPath ? 'Execute' : 'Execute without backup'}</button></footer>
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
            <button type="button" disabled={busy || !tab.sql} onClick={async () => { if (await confirmAction('Clear this SQL draft?')) onChange(''); }}><Eraser/>Clear</button>
            <button type="button" disabled={busy || !tab.sql.trim()} onClick={formatDraft}><AlignLeft/>Format</button>
            <button type="button" disabled={busy || checking || !!warning || !tab.sql.trim()} onClick={() => {
                const ed = instance.current;
                const selection = ed?.getSelection();
                const selected = selection && !selection.isEmpty() ? ed?.getModel()?.getValueInRange(selection) : undefined;
                setAdvisor({ sql: selected ?? ed?.getValue() ?? tab.sql, scope: selected ? 'Selected SQL' : 'Full draft', tabId: tab.id });
            }}>SQL Advisor</button>
            <button type="button" aria-expanded={historyOpen} onClick={() => setHistoryOpen(v => !v)}><History/>History</button>
            <label className="df-history-record" title="Stores executed SQL locally in plain text"><input type="checkbox" checked={recordHistory} onChange={e => setRecordHistory(e.target.checked)}/>Record history</label>
            <div className="df-query-timeout hex-query-timeout"><label htmlFor={timeoutId}>Timeout</label><ConnectionSelect<string> id={timeoutId} label="Query timeout" disabled={busy} value={String(timeoutSeconds)} options={[15,30,60,120,300].map(n=>({value:String(n),label:`${n}s`}))} onChange={v=>setTimeoutSeconds(Number(v))}/></div>
            <div className="df-query-timeout hex-query-timeout" title="Maximum rows returned for non-pageable SQL; independent of rows per page"><label htmlFor={`${timeoutId}-result-limit`}>Max rows</label><ConnectionSelect<string> id={`${timeoutId}-result-limit`} label="Max rows" disabled={busy || checking || !!warning} value={String(resultLimit)} options={RESULT_LIMITS.map(n=>({value:String(n),label:n.toLocaleString()}))} onChange={v=>{try { saveResultLimit(Number(v)); } catch(error) { setHistoryError(String(error)); }}}/></div>
            <span role="status">{checking ? 'Analyzing SQL…' : busy ? state?.progress ? `Receiving ${state.progress.received.toLocaleString()} rows…` : 'Executing…' : connected ? 'Ready' : 'Offline'}</span>
        </div>
        {guardianSettings && <section className="hex-guardian-settings">
            <strong>Guardian settings &amp; activity</strong>
            <div><button type="button" onClick={()=>refreshActivity(n=>n+1)}>Refresh</button> <button type="button" onClick={async()=>{if(await confirmAction('Clear local Guardian activity?')) {try {clearActivity();refreshActivity(n=>n+1);}catch(error){setHistoryError(String(error));}}}}>Clear activity</button></div>
            <p>Local decision history (up to 200 entries). Approval is not proof of execution.</p>
            <div className="hex-guardian-activity">{activity.length ? activity.map((a,i)=><div key={i}>{new Date(a.at).toLocaleString()} · {a.kind} · {a.risk} · {a.decision}</div>) : 'No activity recorded.'}</div>
        </section>}
        {historyError && <div className="df-history-error" role="alert">{historyError}</div>}
        {historyOpen && <QueryHistory connectionId={tab.connectionId} onClose={() => setHistoryOpen(false)} onRestore={async sql => { if (!busy && (!tab.sql.trim() || await confirmAction('Replace the current SQL draft?'))) { onChange(sql); setHistoryOpen(false); } }}/>}
        <div className={`df-query-panes${maximized&&state?" df-results-maximized":""}`} ref={panes}>
        <SqlEditor tabId={tab.id} value={tab.sql} onChange={onChange} preferences={preferences} onMount={ed => {
            instance.current = ed;
            setMounted(v => v+1);
            selectionListener.current?.dispose();
            selectionListener.current = ed.onDidChangeCursorSelection(e => setHasSelection(!e.selection.isEmpty()));
            setHasSelection(!(ed.getSelection()?.isEmpty() ?? true));
        }}/>
        {state && <><div className="df-result-splitter" role="separator" aria-label="Resize query results" aria-orientation="horizontal" aria-valuemin={20} aria-valuemax={75} aria-valuenow={split} onDoubleClick={()=>resize(45)} tabIndex={0} onPointerDown={e => e.currentTarget.setPointerCapture(e.pointerId)} onPointerMove={e => {if (e.currentTarget.hasPointerCapture(e.pointerId) && panes.current) {const rect = panes.current.getBoundingClientRect(); if (rect.height) resize((rect.bottom - e.clientY) / rect.height * 100);}}} onKeyDown={e => {if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {e.preventDefault(); resize(split + (e.key === 'ArrowUp' ? 5 : -5));}}}/>
        <div className="df-execution-output" style={{flexBasis: `${split}%`}}>
            {state.script && <div className="df-script-results" role="group" aria-label="Statement results">{state.script.map((item,i)=><button type="button" key={i} disabled={busy} aria-pressed={resultIndex===i || (resultIndex===-1 && i===state.script!.length-1)} onClick={()=>setResultIndex(i)}>Statement {i+1} · {item.status}</button>)}{busy && <span>Executing statement {state.script.length+1}…</span>}</div>}
            <QueryResultPanel key={`${tab.id}-${resultIndex}`} state={shown ?? state} onPage={(page,limit,count)=>{if(canRun && state.input && state.result?.page && state.input.connectionId===tab.connectionId && state.input.database===tab.database) void runs.run(tab.id,{...state.input,page,limit,count});}} pageDisabled={!!state.script || !canRun || state.input?.connectionId!==tab.connectionId || state.input?.database!==tab.database} maximized={maximized} onToggleMaximize={()=>setMaximized(v=>!v)}/>

        </div></>}
        </div>
    </>;
}
