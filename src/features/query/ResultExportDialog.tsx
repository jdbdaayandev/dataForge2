import { useEffect, useRef, useState } from 'react';
import { Download, X } from 'lucide-react';
import type { QueryCell, QueryResult } from './query.service';
import { buildExport, saveResult, type ExportFormat } from './result-export';
type Scope='page'|'filtered'|'loaded';
export default function ResultExportDialog({result,pageRows,filtered,visible,onClose,onExport}: {result:QueryResult;pageRows:QueryCell[][];filtered:QueryCell[][];visible:number[];onClose:()=>void;onExport:()=>void}) {
    const ref=useRef<HTMLDialogElement>(null);
    const [format,setFormat]=useState<ExportFormat>('csv');
    const [scope,setScope]=useState<Scope>('page');
    const [allColumns,setAllColumns]=useState(false);
    const [headers,setHeaders]=useState(true);
    const [safe,setSafe]=useState(true);
    const [delimiter,setDelimiter]=useState(',');
    const [name,setName]=useState('dataforge-results');
    const [busy,setBusy]=useState(false);
    const [error,setError]=useState('');
    useEffect(()=>{const dialog=ref.current;dialog?.showModal();return()=>dialog?.close();},[]);
    const rows=scope==='page'?pageRows:scope==='filtered'?filtered:result.rows;
    const indices=allColumns?result.columns.map((_,i)=>i):visible;
    async function run(){setBusy(true);setError('');try{await saveResult(format,name,buildExport(result,rows,indices),headers,delimiter,safe);onExport();onClose();}catch(e){setError(e instanceof Error?e.message:String(e));setBusy(false);}}
    return <dialog ref={ref} className="df-export-dialog" onCancel={e=>{e.preventDefault();if(!busy)onClose();}} aria-label="Export query results">
        <form onSubmit={e=>{e.preventDefault();if(!busy)void run();}}>
            <header><strong>Export query results</strong><button type="button" disabled={busy} onClick={onClose} aria-label="Close"><X size={15}/></button></header>
            <fieldset disabled={busy}>
                <label>Format</label><div className="df-export-formats">{(['csv','xlsx','json'] as const).map(f=><button key={f} type="button" aria-pressed={format===f} onClick={()=>setFormat(f)}>{f==='xlsx'?'Excel':f.toUpperCase()}</button>)}</div>
                <label>Rows</label>{(['page','filtered','loaded'] as const).map(s=><label key={s} className="df-export-check"><input type="radio" name="export-scope" checked={scope===s} onChange={()=>setScope(s)}/>{s==='page'?'Current displayed page':s==='filtered'?'All filtered loaded rows':'All loaded rows'} ({(s==='page'?pageRows:s==='filtered'?filtered:result.rows).length.toLocaleString()})</label>)}
                <label className="df-export-check"><input type="checkbox" checked={allColumns} onChange={e=>setAllColumns(e.target.checked)}/> Include hidden columns</label>
                {format!=='json'&&<label className="df-export-check"><input type="checkbox" checked={headers} onChange={e=>setHeaders(e.target.checked)}/> Include column headers</label>}
                {format==='csv'&&<><label>Delimiter</label><div className="df-export-formats">{[[',','Comma'],[';','Semicolon'],['\t','Tab']].map(([v,l])=><button key={v} type="button" aria-pressed={delimiter===v} onClick={()=>setDelimiter(v)}>{l}</button>)}</div><label className="df-export-check"><input type="checkbox" checked={safe} onChange={e=>setSafe(e.target.checked)}/> Protect against spreadsheet formulas</label></>}
                <label htmlFor="df-export-name">File name (without extension)</label><input id="df-export-name" value={name} onChange={e=>setName(e.target.value)}/>
                <p>{rows.length.toLocaleString()} rows · {indices.length} columns. {result.page?'Only the fetched server page is available. ':''}{result.truncated?'Backend result is truncated. ':''}{format==='json'?'JSON preserves NULL and duplicate column names.':''}</p>
            </fieldset>
            {error&&<p role="alert" className="df-message-error">{error}</p>}
            <footer><button type="button" disabled={busy} onClick={onClose}>Cancel</button><button type="submit" disabled={busy||!indices.length}><Download size={13}/>{busy?'Preparing…':'Export'}</button></footer>
        </form>
    </dialog>;
}
