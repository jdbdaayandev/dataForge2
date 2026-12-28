import { AdvancedImportReview } from './AdvancedImportReview';
import { publishDatabaseChange } from '../explorer/metadata-events';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { TransferLayout, TransferStatus, TransferMetrics, FormatIcon } from './TransferLayout';
import { useEffect, useRef, useState } from 'react';
import { Button, Checkbox, Dialog, Select } from '../../components/ui';
import { database } from '../../services/database';
import { executeQuery } from '../query/query.service';
import { metadataValue } from '../table-data/alter-table';
import { quoteTableIdentifier as q } from '../table-data/table-data.service';
import { MAX_PREVIEW_BYTES, type ImportPreview } from './import-preview';
import { autoMap, mappingErrors, writable, required, type DestinationColumn, type ColumnMapping } from './import-mapping';
import { normalizeRows, normalizeSheet, type StructuredRows } from './structured-import';
import './export-wizard.css';
import './import-wizard.css';
const steps=['Source','Preview','Destination','Mapping','Options','Review'];
export default function ImportWizard({connectionId,schema,table,onClose}:{connectionId:string;schema:string;table:string;onClose:()=>void}){
    const [step,setStep]=useState(0),[file,setFile]=useState<File|null>(null),[delimiter,setDelimiter]=useState(','),[headers,setHeaders]=useState(true);
    const [preview,setPreview]=useState<ImportPreview|null>(null),[tables,setTables]=useState<string[]>([]),[target,setTarget]=useState(table),[columns,setColumns]=useState<DestinationColumn[]>([]),[mapping,setMapping]=useState<ColumnMapping>([]);
    const [busy,setBusy]=useState(false),[error,setError]=useState(''),[mode,setMode]=useState('insert');
    const structured=useRef<StructuredRows|null>(null);
    const active=useRef(true);const locked=useRef(false);
    useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
    const [path,setPath]=useState('');const job=useRef('');const [cancelling,setCancelling]=useState(false);
    const [format,setFormat]=useState('csv');
    const fileInput=useRef<HTMLInputElement>(null);
    async function browse(){
        if(locked.current||busy)return;
        if(format!=='csv'){fileInput.current?.click();return;}
        locked.current=true;setBusy(true);setError('');
        try{
            const selected=await invoke<string|null>('database_stream_pick');
            if(!active.current||!selected)return;
            if(!/\.csv$/i.test(selected))throw Error('Select a .csv file');
            resetSource();setPath(selected);
        }catch(e){if(active.current)setError(String(e));}
        finally{locked.current=false;if(active.current)setBusy(false);}
    }
    function chooseFile(selected:File){
        const ext=selected.name.split('.').pop()?.toLowerCase()??'';
        if(ext!==format||!['json','sql','xlsx'].includes(ext)){setError('Select a file matching the selected format.');return;}
        if(selected.size>MAX_PREVIEW_BYTES){setError('This format is limited to 5 MiB.');return;}
        resetSource();setFile(selected);
    }
    function resetSource(){setPath('');setFile(null);setPreview(null);setMapping([]);structured.current=null;setError('');}
    function selectFormat(value:string){if(value!==format){resetSource();setFormat(value);}}
    const errors=mappingErrors(mapping,columns,preview?.columns.length??0);
    const review=steps.length-1;
    const [runState,setRunState]=useState<'idle'|'running'|'success'|'failed'>('idle');
    const [progress,setProgress]=useState({processed:0,total:0,bytesRead:0,bytesTotal:0});
    const [elapsed,setElapsed]=useState(0);
    useEffect(()=>{if(runState!=='running')return;const start=performance.now();const timer=window.setInterval(()=>setElapsed((performance.now()-start)/1000),250);return()=>window.clearInterval(timer);},[runState]);
    async function startImport(){
        if(locked.current||(!path&&!structured.current)||!preview||errors.length||!['csv','json','xlsx'].includes(format)||runState!=='idle')return;
        locked.current=true;setBusy(true);setError('');setRunState('running');setProgress({processed:0,total:0,bytesRead:0,bytesTotal:0});
        const started=performance.now();let stop:(()=>void)|undefined;
        try{
            const indices=mapping.flatMap((v,i)=>v===null?[]:[i]);
            const jobId=crypto.randomUUID();job.current=jobId;
            type P={jobId:string;processed:number;total:number;bytesRead:number;bytesTotal:number};
            stop=await listen<P>(path?'dataforge-stream-import-progress':'dataforge-import-progress',e=>{if(active.current&&e.payload.jobId===jobId)setProgress({...e.payload,bytesRead:e.payload.bytesRead??e.payload.processed,bytesTotal:e.payload.bytesTotal??e.payload.total});});
            const result=path?await invoke<P>('database_stream_import',{input:{connectionId,database:schema,table:target,columns:indices.map(i=>mapping[i]),indices,expectedColumns:preview.columns,source:{path,delimiter,headers},jobId}}):await invoke<P>('database_batch_import',{input:{connectionId,database:schema,table:target,columns:indices.map(i=>mapping[i]),rows:structured.current!.rows.map(r=>indices.map(i=>r[i])),jobId}});
            if(active.current){setProgress({...result,bytesRead:result.bytesRead??result.processed,bytesTotal:result.bytesTotal??result.total});setRunState('success');}
        }catch(e){if(active.current){setError(String(e));setRunState('failed');}}
        finally{publishDatabaseChange(connectionId,'data');job.current='';stop?.();locked.current=false;if(active.current){setBusy(false);setElapsed((performance.now()-started)/1000);}}
    }
    async function next(){
        if(locked.current)return;locked.current=true;setBusy(true);setError('');
        try{
            if(step===0){
                if(!file&&!path)throw Error('Choose a source file');
                if(file&&file.size>MAX_PREVIEW_BYTES)throw Error('Excel, JSON and SQL files are limited to 5 MiB.');
                if(!['csv','json','sql','xlsx'].includes(format))throw Error('Unsupported file format');
                if(file&&file.name.split('.').pop()?.toLowerCase()!==format)throw Error('Source file extension does not match selected format.');
                let result:ImportPreview;
                structured.current=null;
                if(path)result=await invoke<ImportPreview>('database_stream_preview',{source:{path,delimiter,headers}});
                else if(format==='json'||format==='xlsx'){
                    let data:StructuredRows;
                    if(format==='json')data=normalizeRows(JSON.parse((await file!.text()).replace(/^\uFEFF/,'')));
                    else {const x=await import('xlsx');const book=x.read(await file!.arrayBuffer(),{type:'array',sheetRows:100002});const sheet=book.Sheets[book.SheetNames[0]];if(!sheet)throw Error('Empty workbook');const range=x.utils.decode_range(sheet['!ref']??'A1');if((range.e.r+1)*(range.e.c+1)>1000000)throw Error('Excel exceeds cell limit');data=normalizeSheet(x.utils.sheet_to_json<unknown[]>(sheet,{header:1,raw:false,defval:null,blankrows:false}));}
                    structured.current=data;result={columns:data.columns,rows:data.rows.slice(0,100),note:'Preview of bounded structured import; Excel uses first worksheet and displayed cell values.'};
                }
                else if(format==='sql')result={columns:['SQL source'],rows:[[(await file!.text()).slice(0,12000)]],note:'Read-only SQL text preview. Statements are never executed by this wizard.'};
                else throw Error('Unsupported file format');
                if(active.current)setPreview(result);
            }else if(step===1){if(format==='sql')throw Error('SQL is preview only. Select CSV, JSON or Excel to import records.');const list=await database.mysqlTables(connectionId,schema);if(!list.length)throw Error('No destination tables available');if(active.current){setTables(list);setTarget(list.includes(target)?target:list[0]);}}
            else if(step===2){const result=await executeQuery({connectionId,database:schema,sql:`SHOW FULL COLUMNS FROM ${q(schema)}.${q(target)}`,timeoutSeconds:60});if(result.truncated||!result.rows.length)throw Error('Incomplete destination metadata');const fields=result.rows.map(r=>{const name=metadataValue(result,r,'Field'),type=metadataValue(result,r,'Type'),nullable=metadataValue(result,r,'Null'),extra=metadataValue(result,r,'Extra');if(!name||!type||!['YES','NO'].includes(nullable??'')||extra===null)throw Error('Incomplete field metadata');return {name,type,nullable:nullable==='YES',extra:extra??'',defaultValue:metadataValue(result,r,'Default')??null};});if(active.current){setColumns(fields);setMapping(autoMap(preview?.columns??[],fields));}}
            else if(step===3&&errors.length)throw Error(errors.join('; '));
            if(active.current)setStep(s=>s+1);
        }catch(e){if(active.current)setError(String(e));}finally{locked.current=false;if(active.current)setBusy(false);}
    }
    const close=()=>{if(!locked.current)onClose();};
    return <Dialog open size="wide" title="Import Data" onClose={close} footer={runState!=='idle'?<>{busy&&path&&<Button disabled={cancelling} onClick={async()=>{setCancelling(true);try{if(!await invoke<boolean>('database_stream_cancel',{jobId:job.current})){setCancelling(false);setError('Job not ready or already finished.');}}catch(e){setCancelling(false);setError(String(e));}}}>{cancelling?'Cancelling…':'Cancel import'}</Button>}<Button variant="primary" disabled={busy} onClick={close}>{busy?'Importing…':'Finish'}</Button></>:<><Button onClick={close} disabled={busy}>{step===review?'Close':'Cancel'}</Button><Button disabled={busy||step===0} onClick={()=>{setError('');setStep(s=>s-1);}}>Back</Button>{step<review?<Button variant="primary" disabled={busy||(step===0&&!file&&!path)||(step===1&&format==='sql')||(step===2&&(!target||format==='sql'))||(step===3&&errors.length>0)} onClick={()=>void next()}>{busy?'Loading…':'Next'}</Button>:<Button variant="primary" disabled={busy||!['csv','json','xlsx'].includes(format)||errors.length>0} onClick={()=>void startImport()}>Import</Button>}</>}>
        <TransferLayout steps={steps} step={step} schema={schema} direction="Import" state={runState}>
        {step===0&&<><h3>Select source file</h3><p>Choose a local file to preview and map to your database.</p><div className="df-transfer-source-formats">{[["csv","CSV · Import"],["json","JSON · Import"],["sql","SQL · Preview"],["xlsx","Excel · Import"]].map(([f,label])=><button type="button" key={f} aria-pressed={format===f} data-selected={format===f} disabled={busy} onClick={()=>selectFormat(f)}><FormatIcon format={f}/><strong>{label}</strong></button>)}</div><div className="df-import-source-label">Source file</div><div className="df-import-source-row"><FormatIcon format={format}/><span className="df-import-source-name" title={path||file?.name||''}>{path||file?.name||'No file selected'}</span><Button disabled={busy} onClick={()=>void browse()}>Browse…</Button></div>{format!=='csv'&&<input ref={fileInput} key={format} type="file" accept={`.${format}`} hidden disabled={busy} onChange={e=>{const selected=e.currentTarget.files?.[0];e.currentTarget.value='';if(selected)chooseFile(selected);}}/>}{file&&<p>{file.size.toLocaleString()} bytes</p>}{format==='csv'&&<><label>Delimiter<Select size="compact" label="Delimiter" value={delimiter} options={[{value:',',label:'Comma'},{value:';',label:'Semicolon'},{value:'\t',label:'Tab'}]} onChange={setDelimiter} disabled={busy}/></label><Checkbox label="First row contains column names" checked={headers} disabled={busy} onChange={e=>setHeaders(e.target.checked)}/></>}<p>{format==='csv'?'CSV files are streamed directly from disk and support cancellation.':format==='sql'?'SQL files are preview only (up to 5 MiB).':'Files up to 5 MiB are supported.'}</p></>}
        {step===1&&preview&&<><h3>Source preview</h3><p>{preview.rows.length} preview records · {preview.columns.length} columns</p><div className="df-import-grid"><table><thead><tr>{preview.columns.map((c,i)=><th key={i}>{c||`Column ${i+1}`}</th>)}</tr></thead><tbody>{preview.rows.map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j} title={v?.slice(0,1000)}>{v===null?<em>NULL</em>:v.slice(0,12000)}</td>)}</tr>)}</tbody></table></div><p>{preview.note}</p></>}
        {step===2&&<><h3>Destination table</h3><Select size="compact" label="Destination table" value={target} options={tables.map(t=>({value:t,label:t}))} onChange={setTarget} disabled={busy}/><p>Only existing tables in the selected database are supported in this phase. {format==='sql'&&'SQL is read-only and cannot be mapped.'}</p></>}
        {step===3&&preview&&<><h3>Column mapping</h3><div className="df-import-map-tools"><Button size="compact" onClick={()=>setMapping(autoMap(preview.columns,columns))}>Auto match</Button><Button size="compact" onClick={()=>setMapping(preview.columns.map(()=>null))}>Clear mapping</Button><span>{mapping.filter(x=>x!==null).length} of {preview.columns.length} mapped</span></div><div className="df-import-grid"><table><thead><tr><th>Source column</th><th>Sample value</th><th>Destination field</th></tr></thead><tbody>{preview.columns.map((c,i)=><tr key={i}><td>{c||`Column ${i+1}`} <small>#{i+1}</small></td><td>{preview.rows[0]?.[i]?.slice(0,200)??'NULL'}</td><td><Select size="compact" label={`Destination for column ${i+1}`} value={mapping[i]??''} options={[{value:'',label:'Ignore column'},...columns.filter(writable).map(f=>({value:f.name,label:`${f.name} · ${f.type}${required(f)?' *':''}`}))]} onChange={v=>setMapping(old=>old.map((x,j)=>j===i?v||null:x))}/></td></tr>)}</tbody></table></div><p>Auto-increment and generated fields are excluded. * Required field.</p>{errors.length>0&&<div role="alert" className="df-import-map-errors">{errors.map((e,i)=><div key={i}>{e}</div>)}</div>}</>}
        {step===4&&<><h3>Import mode</h3><Select size="compact" label="Import mode" value={mode} options={[{value:'insert',label:'Insert new records'}]} onChange={setMode}/><p>Update, upsert and destructive replacement are not enabled.</p>{preview&&<AdvancedImportReview connectionId={connectionId} schema={schema} table={target} format={format} sources={preview.columns} rows={preview.rows} columns={columns} mapping={mapping} disabled={busy}/>}</>}
        {step===5&&runState==='idle'&&<><h3>Review import configuration</h3><dl><dt>Source</dt><dd>{path||file?.name}</dd><dt>Format</dt><dd>{format.toUpperCase()}</dd><dt>Destination</dt><dd>{schema}.{target}</dd><dt>Mode</dt><dd>Insert new records</dd><dt>Target columns</dt><dd>{mapping.filter(x=>x!==null).join(', ')}</dd></dl><p role="status">All records are committed together; duplicate keys cause rollback. JSON and Excel use bounded batch import.</p></>}
        {runState!=='idle'&&<TransferStatus state={runState} title={runState==='success'?'Import completed successfully':runState==='failed'?'Import failed':'Importing records…'} description={`${schema}.${target}`}><TransferMetrics items={[[runState==='success'?'Committed records':'Processed records',progress.processed.toLocaleString()],['Total records',progress.total?progress.total.toLocaleString():'Unknown until complete'],['Elapsed time',`${elapsed.toFixed(1)} s`],['Average processing rate',elapsed>0?`${Math.round(progress.processed/elapsed).toLocaleString()}/s`:'—']]}/><progress max={Math.max(1,progress.bytesTotal)} value={runState==='success'?progress.bytesTotal:Math.min(progress.bytesRead,Math.max(0,progress.bytesTotal-1))}/><p>{runState==='success'?'100% · Transaction committed':runState==='failed'?'Commit not confirmed. Review the error before retrying.':progress.bytesTotal?`${Math.min(99,Math.floor(progress.bytesRead/progress.bytesTotal*100))}% · Progress; awaiting commit`:'Preparing source records…'}</p></TransferStatus>}{busy&&runState==='idle'&&<p role="status">Loading preview or metadata…</p>}{error&&<p role="alert">{error}</p>}</TransferLayout>
    </Dialog>;
}
