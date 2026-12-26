import { EmptyState, Feedback } from '../../components/ui/Feedback';
import { Button } from '../../components/ui';
import { memo, useEffect, useId, useState } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import type { Run } from './QueryExecutionWorkspace';
import QueryResultGrid from './QueryResultGrid';
import QueryProgressStatus from './QueryProgressStatus';


const StableQueryResultGrid = memo(QueryResultGrid);

const tabs = ['Result', 'Messages', 'Execution Info'] as const;
type Panel = typeof tabs[number];
export default function QueryResultPanel({ state, maximized, onToggleMaximize, onPage, pageDisabled }: { state: Run; maximized: boolean; onToggleMaximize: () => void; onPage:(page:number,limit:number,count:boolean)=>void; pageDisabled:boolean }) {
    const [active, setActive] = useState<Panel>('Messages');
    const id = useId();
    const preview = state.status === 'running' ? state.progress : undefined;
    const result = state.status === 'running' ? preview?.preview : state.result;
    useEffect(() => {
        if (preview) setActive('Result');
        else if(state.status !== 'running' || !state.result) setActive(state.result?.columns.length && state.status !== 'error' ? 'Result' : 'Messages');
    }, [state.status, state.result, preview?.preview]);
    const message = state.status === 'running' ? 'Executing SQL…' : state.status === 'error' ? state.error ?? 'Query failed.' : 'Statement completed successfully.';
    return <>
        <div className="df-result-tabs" role="tablist" aria-label="Query output">
            {tabs.map((tab, index) => <button key={tab} id={`${id}-${index}`} type="button" role="tab" aria-selected={active === tab} aria-controls={`${id}-panel`} tabIndex={active === tab ? 0 : -1} onClick={() => setActive(tab)} onKeyDown={e => {
                const next = e.key === 'ArrowRight' ? (index + 1) % tabs.length : e.key === 'ArrowLeft' ? (index + tabs.length - 1) % tabs.length : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : -1;
                if (next < 0) return;
                e.preventDefault(); e.stopPropagation(); setActive(tabs[next]); document.getElementById(`${id}-${next}`)?.focus();
            }}>{tab}</button>)}
            <Button size="compact" variant="outline" type="button" className="df-result-maximize" role="button" aria-label={maximized?"Restore editor":"Maximize results"} title={maximized?"Restore editor":"Maximize results"} onClick={onToggleMaximize}>{maximized?<Minimize2 size={13}/>:<Maximize2 size={13}/>}</Button>
        </div>
        {state.status === 'running' && <QueryProgressStatus startedAt={state.startedAt} progress={preview} cancelling={state.cancelling} notice={state.cancelNotice}/>}
        <div className="df-result-body" id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${tabs.indexOf(active)}`}>
            <div className="df-result-grid-pane" hidden={active !== 'Result'}>
                {result?.columns.length ? <StableQueryResultGrid result={result} directInput={state.status==='success' && state.input && eligibleDirect(state.input.sql) ? state.input : undefined} onServerPage={onPage} busy={pageDisabled || state.status === 'running'}/> : <EmptyState loading={state.status === 'running'} tone={state.status === 'error' ? 'error' : 'info'} title={state.status === 'running' ? 'Waiting for results…' : state.status === 'error' ? 'Query failed' : 'No tabular result available'} description={state.status === 'error' ? state.error ?? 'See Messages for details.' : state.status === 'running' ? undefined : 'Statements without result columns do not return a grid.'} action={state.status === 'error' ? <Button size="compact" variant="outline" onClick={()=>setActive('Messages')}>View messages</Button> : undefined}/>}
            </div>
            {active === 'Messages' && <div className="df-result-details">
                <Feedback tone={state.status === 'error' ? 'error' : state.status === 'running' ? 'info' : 'success'}>{message}</Feedback>
                {state.status === 'error' && state.diagnostic && <><dl><dt>Error code</dt><dd>{state.diagnostic.number ?? '—'}</dd><dt>SQLSTATE</dt><dd>{state.diagnostic.sqlState ?? '—'}</dd><dt>Statement line</dt><dd>{state.diagnostic.line ?? '—'}</dd></dl>{state.diagnostic.hint && <p>{state.diagnostic.hint}</p>}<Button size="compact" variant="outline" type="button" onClick={() => { void navigator.clipboard.writeText([state.diagnostic?.number, state.diagnostic?.sqlState, message].filter(v=>v!==undefined).join(' · ')).catch(()=>{}); }}>Copy error details</Button></>}
                {result?.truncated && <p>Result truncated by backend limits. Additional rows may exist.</p>}
                {result && <p>Affected rows: {result.affectedRows} · Last insert ID: {result.lastInsertId}</p>}
            </div>}
            {active === 'Execution Info' && <div className="df-result-details"><dl>
                <dt>Database</dt><dd>{state.database ?? '(none)'}</dd>
                <dt>Status</dt><dd>{state.status}</dd>
                <dt>Duration</dt><dd>{result ? `${result.elapsedMs} ms` : '—'}</dd>
                <dt>Client delivery duration</dt><dd>{result?.clientElapsedMs == null ? '—' : `${result.clientElapsedMs.toFixed(1)} ms`}</dd>
                <dt>First batch received</dt><dd>{result?.firstBatchMs == null ? '—' : `${result.firstBatchMs.toFixed(1)} ms`}</dd>
                <dt>Returned rows</dt><dd>{result?.rows.length ?? '—'}</dd>
                <dt>Affected rows</dt><dd>{result?.affectedRows ?? '—'}</dd>
                <dt>Last insert ID</dt><dd>{result?.lastInsertId ?? '—'}</dd>
                <dt>Truncated</dt><dd>{result ? (result.truncated ? 'Yes' : 'No') : '—'}</dd>
            </dl></div>}
        </div>
        {(active !== 'Result' || !result?.columns.length) && <div className="df-result-summary df-result-footer" role="status"><span>{state.status === 'running' ? 'Executing…' : state.status === 'error' ? 'Query failed' : 'Query completed'}</span><span>{result ? `${result.rows.length} returned · ${result.elapsedMs} ms${result.truncated ? ' · Truncated' : ''}` : ''}</span></div>}
    </>;
}

// UI hint only: Rust independently validates the SQL before replay.
function eligibleDirect(sql:string):boolean {
    return /^SELECT\b/i.test(sql.trim()) && /\bFROM\b/i.test(sql);
}
