import { useEffect, useRef, useState } from 'react';
import { analyzeQuery } from '../guardian/guardian.service';
import { policyBlock, readEnvironment } from '../guardian/environment';
import { parseQueryError, type QueryDiagnostic } from './query-errors';
import { executeQuery, cancelQuery, type QueryInput, type QueryResult, type QueryProgress } from './query.service';
import type { WorkspaceTab } from '../workspace/useWorkspace';
import { splitSqlScript } from './sql-script';

export type Run = { startedAt?: number; cancelling?: boolean; cancelNotice?: string; progress?: QueryProgress; script?: Run[]; scriptIndex?: number; status: 'running' | 'success' | 'error'; result?: QueryResult; error?: string; diagnostic?: QueryDiagnostic; source?: { draft: string; startLine: number }; database: string | null; input?: QueryInput };
export function useQueryRuns(tabs: WorkspaceTab[]) {
    const [states, setStates] = useState<Record<string, Run>>({});
    const pending = useRef(new Map<string, string>());
    const buffers = useRef(new Map<string, AbortController>());
    const stopped = useRef(new Set<string>());
    const live = useRef(new Set<string>());
    live.current = new Set(tabs.filter(t => t.kind === 'query').map(t => t.id));
    useEffect(() => {
        for (const [id, requestId] of pending.current) {
            if (!live.current.has(id)) {
                const controller = buffers.current.get(id);
                if (controller?.signal.aborted) continue;
                controller?.abort();
                stopped.current.add(id);
                void (async () => {
                    for (let attempt = 0; attempt < 5 && pending.current.get(id) === requestId; attempt++) {
                        try { if (await cancelQuery(requestId)) return; } catch { /* best effort */ }
                        if (attempt < 4) await new Promise<void>(resolve => setTimeout(resolve, 100));
                    }
                })();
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
        const controller = new AbortController();
        buffers.current.set(id, controller);
        input = { ...input, requestId };
        const startedAt = performance.now();
        setStates(old => {
            const previous = old[id];
            // Keep only pagination metadata, never the previous dataset or script.
            const reuseColumns = input.page != null && input.page !== 1 &&
                previous?.result?.page && previous.input?.sql === input.sql &&
                previous.input?.connectionId === input.connectionId &&
                previous.input?.database === input.database;
            const result = reuseColumns && previous?.result
                ? { ...previous.result, rows: [] }
                : undefined;
            return { ...old, [id]: { status: 'running', startedAt, database: input.database, input, result } };
        });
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
            }, controller.signal);
            if (live.current.has(id) && pending.current.get(id) === requestId) setStates(old => ({ ...old, [id]: { status: 'success', result: result.columns.length===0 && result.page && input.page !== 1 && old[id]?.result && old[id].input?.sql===input.sql && old[id].input?.connectionId===input.connectionId && old[id].input?.database===input.database ? {...result,columns:old[id].result!.columns}:result, database: input.database, input } }));
        } catch (error) {
            if (live.current.has(id) && pending.current.get(id) === requestId) setStates(old => ({ ...old, [id]: { status: 'error', error: parseQueryError(error).message, diagnostic: parseQueryError(error), source, database: input.database } }));
        } finally { if (pending.current.get(id) === requestId) { pending.current.delete(id); buffers.current.delete(id); stopped.current.delete(id); } }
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

