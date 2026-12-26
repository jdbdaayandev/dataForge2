import { subscribeMetadataChange } from '../explorer/metadata-events';
import { confirmAction } from '../../components/ui/action-dialog';
import { Button, Input } from '../../components/ui';
import TableFilterPanel from './TableFilterPanel';
import { emptyView, type TableView } from './table-filter';
import { useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw, Table2, Square, KeyRound, Columns3 } from 'lucide-react';
import type { ObjectTab } from '../workspace/useWorkspace';
import { cancelQuery, type QueryResult, type QueryCell } from '../query/query.service';
import { saveRows } from './mutation.service';
import PendingChanges from './PendingChanges';
import QueryResultGrid from '../query/QueryResultGrid';
import ExportWizard from '../transfer/ExportWizard';
import type { ExportFormat } from '../query/result-export';
import type { TableMetadata } from './table-metadata';
import { loadTableMetadata, loadTablePage } from './table-data.service';
import { parseQueryError } from '../query/query-errors';
import '../query/query-execution.css';
import './table-data.css';
import { getTableDraft, putTableDraft, discardTableDraft, sameCell, savingTables, uncertainTables } from './table-drafts';

export default function TableDataWorkspace({ tab, connected, onDataChanged, onInitialDataReady, onRequestCount, exactCount }: { tab: ObjectTab; connected: boolean; onDataChanged?: () => void; onInitialDataReady?: () => void; onRequestCount: () => void; exactCount: string | null }) {
    const [directExport,setDirectExport]=useState<ExportFormat|null>(null);
    const [result, setResult] = useState<QueryResult | null>(()=>getTableDraft(tab.id)?.result ?? null);
    const [metadata, setMetadata] = useState<TableMetadata | null>(()=>getTableDraft(tab.id)?.metadata ?? null);
    const [view,setView]=useState<TableView>(()=>getTableDraft(tab.id)?.view ?? emptyView());
    const [showFilter,setShowFilter]=useState(false);
    const [showChanges,setShowChanges]=useState(true);
    const [inserting,setInserting]=useState(false);
    const [newValues,setNewValues]=useState<Record<string,QueryCell>>({});
    const [showMetadata, setShowMetadata] = useState(false);
    const [busy, setBusy] = useState(false);
    const [saving,setSaving]=useState(()=>savingTables.has(tab.id));
    const [notice,setNotice]=useState('');
    const [error, setError] = useState('');
    const pending = useRef<string | null>(null);
    const [externalRevision, setExternalRevision] = useState(0);
    const appliedRevision = useRef(0);
    const schemaDirty = useRef(false);
    useEffect(() => subscribeMetadataChange(change => {
        if (change.connectionId !== tab.connectionId || change.sourceTabId === tab.id) return;
        if (change.scope !== 'data') schemaDirty.current = true;
        setExternalRevision(v => v + 1);
    }), [tab.connectionId, tab.id]);
    useEffect(() => () => {
        const id = pending.current;
        pending.current = null;
        if (id) void cancelQuery(id).catch(() => {});
    }, []);
    useEffect(() => { if(connected && !getTableDraft(tab.id)) void load(1, 1000, true); }, [tab.id, connected]);
    async function load(page = 1, limit = 1000, count = true, refreshMetadata = false, nextView = view) {
        if (savingTables.has(tab.id) || inserting || pending.current || !connected || getTableDraft(tab.id)) return;
        
        const id = crypto.randomUUID();
        pending.current = id;
        setBusy(true); setError('');
        try {
            const active = () => pending.current === id;
            const schema = !metadata || refreshMetadata ? await loadTableMetadata(tab, id, active) : metadata;
            if (!active()) return;
            setMetadata(schema);
            const knownTotal = !count && !refreshMetadata && nextView === view ? (view.filters.length === 0 ? (exactCount !== null && Number.isSafeInteger(Number(exactCount)) ? Number(exactCount) : null) : result?.total ?? null) : null;
            const shouldCount = nextView.filters.length > 0 && (count || knownTotal === null);
            const data = await loadTablePage(tab, id, page, limit, shouldCount, active, schema, nextView, knownTotal);
            if (pending.current === id) { setResult(data); setView(nextView);  }
        } catch (e) {
            if (pending.current === id) setError(parseQueryError(e).message);
        } finally {
            if (pending.current === id) { pending.current = null; setBusy(false); }
        }
    }
    async function stop() {
        const id = pending.current;
        if (!id) return;
        pending.current = null;
        setBusy(false);
        setError('Loading stopped.');
        try { await cancelQuery(id); } catch { /* Ignore late cancellation errors. */ }
    }
    useEffect(() => {
        if (connected && !busy && (result || error)) onInitialDataReady?.();
    }, [connected, busy, result, error, onInitialDataReady]);
    const draft = getTableDraft(tab.id);
    useEffect(() => {
        if (externalRevision === appliedRevision.current || !connected || busy || saving || inserting || draft || uncertainTables.has(tab.id) || pending.current) return;
        appliedRevision.current = externalRevision;
        const refreshMetadata = schemaDirty.current;
        schemaDirty.current = false;
        void load(result?.page ?? 1, result?.limit ?? 1000, true, refreshMetadata);
    }, [externalRevision, connected, busy, saving, inserting, draft, result]);
    function edit(row: QueryCell[], col: number, value: QueryCell): string | void {
        if (!connected || inserting || uncertainTables.has(tab.id) || savingTables.has(tab.id) || busy || !result || !metadata?.primaryKey.length) return 'Editing unavailable.';
        const index = result.rows.indexOf(row), name = result.columns[col]?.name;
        const field = metadata.columns.find(c=>c.name===name);
        if(draft?.deleted?.has(index)) return "Undo deletion before editing.";
        if(index<0 || !field || field.generated || field.autoIncrement || metadata.primaryKey.includes(name) || row[col]?.kind==='hex') return 'This cell is read-only.';
        if(value.kind==='null' && !field.nullable) return 'This column does not allow NULL.';
        if(value.kind==='text') {
            if(/^(tinyint|smallint|mediumint|int|integer|bigint)\b/i.test(field.dataType) && !/^[+-]?\d+$/.test(value.value)) return 'Enter a valid integer.';
            if(/^(decimal|numeric|float|double)\b/i.test(field.dataType) && !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value.value)) return 'Enter a valid number.';
            if(/\bunsigned\b/i.test(field.dataType) && value.value.startsWith('-')) return 'Unsigned values cannot be negative.';
        }
        const original = draft?.original ?? result;
        const changed = new Set(draft?.changed);
        const key = `${index}:${col}`;
        if(sameCell(original.rows[index][col],value)) changed.delete(key); else changed.add(key);
        const rows = result.rows.map((r,i)=>i===index?r.map((c,j)=>j===col?value:c):r);
        const next = {...result,rows};
        putTableDraft(tab.id,{original,result:next,metadata,view,changed,deleted:draft?.deleted,inserted:draft?.inserted}); setResult(next);
    }
    function insert() {
        if(!result || !metadata || !connected || busy || uncertainTables.has(tab.id) || savingTables.has(tab.id)) return;
        for(const c of metadata.columns) {
            if(c.generated || c.autoIncrement) continue;
            const v=Object.prototype.hasOwnProperty.call(newValues,c.name)?newValues[c.name]:undefined;
            if(!v && !c.nullable && c.defaultValue===null) {setError(`Provide a value for ${c.name}.`);return;}
            if(v?.kind==='null' && !c.nullable){setError(`${c.name} does not allow NULL.`);return;}
            if(v?.kind==='text' && /^(tinyint|smallint|mediumint|int|integer|bigint)\b/i.test(c.dataType) && !/^[+-]?\d+$/.test(v.value)){setError(`Invalid integer: ${c.name}`);return;}
        }
        putTableDraft(tab.id,{original:draft?.original??result,result,metadata,view,changed:draft?.changed??new Set(),deleted:draft?.deleted,inserted:[...(draft?.inserted??[]),newValues]});
        setResult({...result});setInserting(false);setNewValues({});setError('');
    }
    function stageDelete(rows: QueryCell[][]) {
        if (!connected || inserting || uncertainTables.has(tab.id) || savingTables.has(tab.id) || busy || !result || !metadata?.primaryKey.length) return;
        const original = draft?.original ?? result;
        const keys = metadata.primaryKey.map(name => original.columns.findIndex(c => c.name === name));
        const indices = rows.map(row => result.rows.indexOf(row));
        if (indices.some(i => i < 0 || keys.some(k => k < 0 || original.rows[i]?.[k]?.kind !== 'text'))) {
            setError('Cannot safely identify selected rows by primary key.'); return;
        }
        const deleted = new Set(draft?.deleted);
        for (const i of indices) deleted.add(i);
        putTableDraft(tab.id, {original, result, metadata, view, changed: draft?.changed ?? new Set(), inserted: draft?.inserted, deleted});
        setResult({...result}); setError('');
    }
    function undoDelete(rows: QueryCell[][]) {
        if (!draft || !result || busy || uncertainTables.has(tab.id) || savingTables.has(tab.id)) return;
        const deleted = new Set(draft.deleted);
        for (const row of rows) deleted.delete(result.rows.indexOf(row));
        putTableDraft(tab.id, {...draft, deleted}); setResult({...result});
    }
    function applyDraft(next: import('./table-drafts').TableDraft) {
        if(savingTables.has(tab.id) || uncertainTables.has(tab.id)) return;
        putTableDraft(tab.id, next);
        setResult({...next.result});
        setError('');
    }
    async function discard() { if(!savingTables.has(tab.id) && draft && await confirmAction(uncertainTables.has(tab.id) ? 'Transaction outcome unknown. Verify the database before discarding. Discard local changes and reload?' : 'Discard staged edits?')) { const uncertain=uncertainTables.has(tab.id);discardTableDraft(tab.id);uncertainTables.delete(tab.id);setResult(uncertain?null:draft.original);setNotice('');setError('');if(uncertain) void load(1,result?.limit??1000,true,true); } }
    async function save() {
        if(!draft || inserting || !connected || busy || savingTables.has(tab.id) || uncertainTables.has(tab.id)) return;
        if(!await confirmAction('Commit all staged changes to the database?')) return;
        savingTables.add(tab.id);setSaving(true);setError('');setNotice('');
        try {
            await saveRows(tab,draft);
            onDataChanged?.();
            discardTableDraft(tab.id);setResult(null);setNotice('Changes committed.');
        } catch(e) {
            const message=String(e);
            if(/(?:COMMIT|ROLLBACK)_UNKNOWN/.test(message)) uncertainTables.add(tab.id);
            setError(message);return;
        } finally {savingTables.delete(tab.id);setSaving(false);}
        await load(result?.page??1,result?.limit??1000,true,true);
    }
    const emptyResult = useMemo<QueryResult>(() => ({ columns: metadata?.columns.map(c => ({name:c.name,dataType:c.dataType})) ?? [], rows: [], affectedRows: "0", lastInsertId: "0", elapsedMs: 0, truncated: false, page: 1, limit: 1000, total: null, hasNext: true }), [metadata]);
    const sharedTotal = exactCount !== null && Number.isSafeInteger(Number(exactCount)) ? Number(exactCount) : null;
    const gridResult = result && view.filters.length === 0 ? {...result, total: sharedTotal, hasNext: sharedTotal === null ? result.hasNext : (result.page ?? 1) * (result.limit ?? 1000) < sharedTotal} : result ?? emptyResult;
    return <section className="df-table-data" aria-label={`Table data: ${tab.name}`}>
        {directExport&&<ExportWizard connectionId={tab.connectionId} schema={tab.database} table={tab.name} initialFormat={directExport} onClose={()=>setDirectExport(null)}/>}
        <div className="df-table-data-toolbar">
            <Table2 size={14}/><strong>{tab.name}</strong>
            <Button size="compact" variant="outline" type="button" disabled={busy || saving || inserting || !!draft || !connected} onClick={() => { onRequestCount(); void load(result?.page ?? 1, result?.limit ?? 1000, true, true); }}><RefreshCw size={13}/>Refresh</Button>
            <Button size="compact" variant="outline" type="button" disabled={!busy} onClick={() => void stop()}><Square size={12}/>Stop</Button>
            <Button size="compact" variant="outline" type="button" disabled={!metadata} aria-expanded={showFilter} onClick={()=>setShowFilter(v=>!v)}>Filter / Sort ({view.filters.length})</Button>
            <Button size="compact" variant="outline" type="button" aria-expanded={showMetadata} disabled={!metadata} onClick={() => setShowMetadata(v => !v)}><Columns3 size={13}/>Columns</Button>
            <Button size="compact" variant="outline" type="button" disabled={!connected || busy || saving || inserting || uncertainTables.has(tab.id) || !metadata || !result} onClick={()=>{setNewValues({});setInserting(true);}}>+ Insert</Button><Button size="compact" variant="outline" type="button" disabled={!draft || inserting || busy || saving || !connected || uncertainTables.has(tab.id)} onClick={()=>void save()}>Save changes</Button><Button size="compact" variant="outline" type="button" disabled={!draft} aria-expanded={showChanges} onClick={()=>setShowChanges(v=>!v)}>Pending changes</Button><Button size="compact" variant="outline" type="button" disabled={!draft || saving} onClick={discard}>Discard changes ({(draft?.changed.size ?? 0)+(draft?.inserted?.length??0)+(draft?.deleted?.size??0)})</Button><span className="df-table-data-mode">{!connected ? "Offline · " : ""}{metadata?.primaryKey.length ? "Editable" : "Read-only"} · {metadata?.primaryKey.length ? `PK: ${metadata.primaryKey.join(', ')}` : metadata ? 'No primary key · Unordered' : 'Loading metadata'}</span>
        </div>
        {showFilter && metadata && <TableFilterPanel metadata={metadata} view={view} disabled={busy || saving || inserting || !!draft || !connected} onApply={next=>void load(1,result?.limit??1000,true,false,next)}/>}
        {inserting && metadata && <div className="df-insert-form"><strong>New row · staged only</strong>{metadata.columns.filter(c=>!c.generated&&!c.autoIncrement).map(c=>{const cell=Object.prototype.hasOwnProperty.call(newValues,c.name)?newValues[c.name]:undefined;return <label key={c.name}>{c.name} · {c.dataType}<Input size="compact" disabled={cell?.kind==='null'} value={cell?.kind==='text'?cell.value:''} placeholder="Default / omitted" onChange={e=>setNewValues(v=>({...v,[c.name]:{kind:'text',value:e.target.value}}))}/><Button size="compact" variant="outline" onClick={()=>setNewValues(v=>{const n={...v};delete n[c.name];return n;})}>Default</Button>{c.nullable&&<Button size="compact" variant="outline" onClick={()=>setNewValues(v=>({...v,[c.name]:{kind:'null'}}))}>NULL</Button>}</label>})}<div><Button size="compact" variant="outline" onClick={insert}>Stage row</Button> <Button size="compact" variant="outline" onClick={()=>setInserting(false)}>Cancel</Button></div></div>}
        {draft && showChanges && <PendingChanges draft={draft} busy={busy || saving || uncertainTables.has(tab.id)} onChange={applyDraft} onClose={()=>setShowChanges(false)}/>}
        {uncertainTables.has(tab.id) && <div role="alert" className="df-table-data-message">Transaction outcome unknown. Verify database records before discarding local changes. Editing and saving are locked.</div>}
        {draft && externalRevision !== appliedRevision.current && <div role="status" className="df-table-data-message">Database changes detected. Refresh deferred until staged edits are saved or discarded.</div>}
        {draft && <div className="df-table-data-message">Staged changes only. Undo or discard all changes to unlock pagination. Save to commit.</div>}
        {notice && <div role="status" className="df-table-data-message">{notice}</div>}
        {saving && <div role="status" className="df-table-data-message">Saving transaction…</div>}
        {error && <div role="alert" className="df-table-data-message">{error}</div>}
        {showMetadata && metadata && <div className="df-table-metadata"><table><thead><tr><th>Column</th><th>Type</th><th>Nullable</th><th>Default (reported)</th><th>Extra</th></tr></thead><tbody>{metadata.columns.map(c => <tr key={c.name}><td>{metadata.primaryKey.includes(c.name) && <KeyRound size={11} aria-label="Primary key"/>} {c.name}</td><td>{c.dataType}</td><td>{c.nullable ? 'Yes' : 'No'}</td><td>{c.defaultValue === null ? 'NULL / unspecified' : c.defaultValue}</td><td>{c.extra || '—'}</td></tr>)}</tbody></table></div>}
        <div className="df-result-grid-pane"><QueryResultGrid result={gridResult} loadingData={busy} awaitingData={!result} onDirectExport={connected&&tab.objectKind==='Tables'&&!draft ? setDirectExport : undefined} busy={busy || saving || inserting || !result} paginationLocked={!!draft || inserting || saving} onDeleteRows={connected && result && metadata?.primaryKey.length ? stageDelete : undefined} onUndoDelete={undoDelete} isDeleted={row=>!!draft?.deleted?.has(gridResult.rows.indexOf(row))} onEdit={connected && result && metadata?.primaryKey.length ? edit : undefined} isModified={(row,col)=>!!draft?.changed.has(`${gridResult.rows.indexOf(row)}:${col}`)} onServerPage={(page, limit, count) => { if (count && view.filters.length === 0 && page === gridResult.page && limit === gridResult.limit) onRequestCount(); void load(page, limit, count && page === gridResult.page && limit === gridResult.limit); }}/></div>
    </section>;
}
