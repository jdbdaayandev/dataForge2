import "./result-export-controls.css";
import { Checkbox } from "../../components/ui/Checkbox";
import { Radio } from "../../components/ui/Radio";
import { useEffect, useRef, useState } from 'react';
import { Download, X, CheckCircle2, Loader2 } from 'lucide-react';
import { Channel, invoke } from '@tauri-apps/api/core';
import { cancelQuery, type QueryInput } from './query.service';
import type { QueryCell, QueryResult } from './query.service';
import { streamExcel, streamResult, type ExportFormat } from './result-export';
type Scope='page'|'filtered'|'loaded'|'database';
export default function ResultExportDialog({result,pageRows,filtered,visible,onClose,onExport,onDirectExport,directInput}: {result:QueryResult;pageRows:QueryCell[][];filtered:QueryCell[][];visible:number[];onClose:()=>void;onExport:()=>void;onDirectExport?:(format:ExportFormat)=>void;directInput?:QueryInput}) {
    const ref=useRef<HTMLDialogElement>(null);
    const [format,setFormat]=useState<ExportFormat>('csv');
    const [scope,setScope]=useState<Scope>('page');
    const [allColumns,setAllColumns]=useState(false);
    const [headers,setHeaders]=useState(true);
    const [safe,setSafe]=useState(true);
    const [delimiter,setDelimiter]=useState(',');
    const [name,setName]=useState('hexora-results');
    const [busy,setBusy]=useState(false);
    const [error,setError]=useState('');
    const [completed,setCompleted]=useState(false);
    const running=useRef(false);
    const controller=useRef<AbortController|null>(null);
    const [written,setWritten]=useState(0);
    useEffect(()=>{const dialog=ref.current;dialog?.showModal();return()=>dialog?.close();},[]);
    const rows=scope==='page'?pageRows:scope==='filtered'?filtered:result.rows;
    const indices=allColumns?result.columns.map((_,i)=>i):visible;
    async function run(){
        if(running.current||completed||!indices.length)return;
        if(scope==='database' && !directInput){onDirectExport?.(format);return;}
        running.current=true;setBusy(true);setError('');setWritten(0);
        const abort=new AbortController();controller.current=abort;
        try{
            // Allow the progress screen to paint before synchronous serialization.
            await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
            if(scope==='database' && directInput){
                const requestId=crypto.randomUUID();
                const channel=new Channel<number>(); channel.onmessage=setWritten;
                const stop=()=>{void cancelQuery(requestId).catch(()=>{});};
                abort.signal.addEventListener('abort',stop,{once:true});
                if(abort.signal.aborted)throw Error('Export cancelled');
                const retry=setInterval(()=>{if(abort.signal.aborted)stop();},250);
                try { await invoke<string>('workspace_direct_query_export',{input:{...directInput,requestId},options:{format,name,headers,delimiter,safe},progress:channel}); }
                finally { clearInterval(retry); abort.signal.removeEventListener('abort',stop); }
            } else if(format==='xlsx') await streamExcel(name,result,rows,indices,headers,setWritten,abort.signal);
            else await streamResult(format,name,result,rows,indices,headers,delimiter,safe,setWritten,abort.signal);
            setCompleted(true);
            onExport();
        }catch(e){setError(e instanceof Error?e.message:String(e));}
        finally{running.current=false;controller.current=null;setBusy(false);}
    }
    return <dialog ref={ref} className="df-export-dialog" onCancel={e=>{e.preventDefault();if(!running.current)onClose();}} aria-label="Export query results">
        <form onSubmit={e=>{e.preventDefault();if(!running.current&&!completed)void run();}}>
            <header><strong>Export query results</strong><button type="button" disabled={busy} onClick={onClose} aria-label="Close"><X size={15}/></button></header>
            {busy?<div role="status" style={{padding:24,textAlign:"center"}}><Loader2 size={28}/><h3>Preparing export…</h3><progress aria-label="Preparing export" max={scope==='database'?undefined:Math.max(1,rows.length)} value={scope==='database'?undefined:written}/><p>{scope==='database'?`${written.toLocaleString()} records written.`:`${written.toLocaleString()} / ${rows.length.toLocaleString()} records written.`}</p></div>:completed?<div role="status" style={{padding:24,textAlign:"center"}}><CheckCircle2 size={32} style={{color:"#22c55e"}}/><h3>Export saved successfully</h3><progress max={100} value={100} aria-label="Preparation complete"/><p>{(scope==='database'?written:rows.length).toLocaleString()} records · {scope==='database'?result.columns.length:indices.length} columns · {format.toUpperCase()}</p><p>Saved in your Hexora workspace Exports folder.</p></div>:<fieldset disabled={busy}>
                <label>Format</label><div className="df-export-formats">{(['csv','xlsx','json'] as const).map(f=><button key={f} type="button" aria-pressed={format===f} onClick={()=>setFormat(f)}>{f==='xlsx'?'Excel':f.toUpperCase()}</button>)}</div>
                <label>Rows</label>{(['page','filtered','loaded'] as const).map(s=><Radio key={s} name="export-scope" checked={scope===s} onChange={()=>setScope(s)}>{s==='page'?'Current displayed page':s==='filtered'?'All filtered loaded rows':'All loaded rows'} ({(s==='page'?pageRows:s==='filtered'?filtered:result.rows).length.toLocaleString()})</Radio>)}
                {(onDirectExport||directInput)&&<Radio name="export-scope" checked={scope==='database'} onChange={()=>setScope('database')}>All records from database</Radio>}
                {scope==='database'&&!directInput?<p>Export the entire saved table directly from the database. Configure columns and destination in the export wizard. Grid filters and unsaved edits are not included.</p>:<>
                {scope==='database'?<p>Reruns the original SQL, including explicit LIMIT. All query columns are exported; grid filters are not applied.</p>:<Checkbox checked={allColumns} onChange={e=>setAllColumns(e.target.checked)} label="Include hidden columns"/>}
                {format!=='json'&&<Checkbox checked={headers} onChange={e=>setHeaders(e.target.checked)} label="Include column headers"/>}
                {format==='csv'&&<><label>Delimiter</label><div className="df-export-formats">{[[',','Comma'],[';','Semicolon'],['\t','Tab']].map(([v,l])=><button key={v} type="button" aria-pressed={delimiter===v} onClick={()=>setDelimiter(v)}>{l}</button>)}</div><Checkbox checked={safe} onChange={e=>setSafe(e.target.checked)} label="Protect against spreadsheet formulas"/></>}
                <label htmlFor="df-export-name">File name (without extension)</label><input id="df-export-name" value={name} onChange={e=>setName(e.target.value)}/>
                <p>{rows.length.toLocaleString()} rows · {indices.length} columns. {result.page?'Only the fetched server page is available. ':''}{result.truncated?'Backend result is truncated. ':''}{format==='json'?'JSON preserves NULL and duplicate column names.':''}</p>
            </>}</fieldset>}
            {error&&<p role="alert" className="df-message-error">{error}</p>}
            <footer>{completed?<button type="button" onClick={onClose}>Finish</button>:<><button type="button" onClick={()=>busy?controller.current?.abort():onClose()}>Cancel</button><button type="submit" disabled={busy||!indices.length}><Download size={13}/>{busy?'Preparing…':scope==='database'&&!directInput?'Continue':'Export'}</button></>}</footer>
        </form>
    </dialog>;
}
