import { useEffect, useRef, useState } from 'react';
import { Button, Checkbox, Dialog, Input } from '../../components/ui';
import { database as db } from '../../services/database';
import { executeQuery } from '../query/query.service';
import { metadataValue } from '../table-data/alter-table';
import { quoteTableIdentifier as q } from '../table-data/table-data.service';
import { CheckCircle2, AlertTriangle, FolderOpen, Loader2 } from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { exportCsv, exportXlsx, exportText, validateTransfer, type CsvProgress, type TransferFormat } from './transfer.service';
import './export-wizard.css';
import { TransferLayout, TransferMetrics, FormatIcon } from './TransferLayout';

const steps = ['Format', 'Tables', 'Columns', 'Destination', 'Review'];
import {exportFolder} from '../workspace/workspace.service';
const formats: {value: TransferFormat; label: string; description: string}[] = [
    {value:'csv',label:'CSV',description:'Delimited text'},
    {value:'xlsx',label:'Excel',description:'Excel workbook'},
    {value:'json',label:'JSON',description:'Structured records'},
    {value:'sql',label:'SQL',description:'SQL data statements'},
];
export default function ExportWizard({connectionId, schema, table, onClose, initialFormat='csv'}: {
    connectionId:string; schema:string; table:string; onClose:()=>void; initialFormat?:TransferFormat;
}) {
    const [step,setStep]=useState(0);
    const [format,setFormat]=useState<TransferFormat>(initialFormat);
    const [tables,setTables]=useState<string[]>([]);
    const [selected,setSelected]=useState<string[]>([table]);
    const [columns,setColumns]=useState<Record<string,string[]>>({});
    const [chosen,setChosen]=useState<Record<string,string[]>>({});
    const [destination,setDestination]=useState('');
    useEffect(()=>{let active=true;exportFolder(format).then(p=>{if(active)setDestination(old=>old||p);}).catch(console.error);return()=>{active=false;};},[format]);
    const [headers,setHeaders]=useState(true);
    const [busy,setBusy]=useState(false);
    const [error,setError]=useState('');
    const [ready,setReady]=useState(false);
    const [progress,setProgress]=useState('');
    const [summary,setSummary]=useState<{finished:number;rows:string;bytes:string;seconds:number;failure:string}|null>(null);
    const [finishedCount,setFinishedCount]=useState(0);
    const [executing,setExecuting]=useState(false);
    const [folderError,setFolderError]=useState('');
    async function openFolder(){
        setFolderError('');
        try{await invoke('database_export_open_folder',{destination:destination.trim()});}
        catch(e){setFolderError(String(e));}
    }
    const running=useRef(false);
    const cancel=useRef(false);const [stopping,setStopping]=useState(false);
    async function startExport(){
        if(running.current||!ready||summary)return;
        cancel.current=false;setStopping(false);running.current=true;setExecuting(true);setBusy(true);setError('');
        let finished=0;let rows=BigInt(0);let bytes=BigInt(0);let failure='';const started=performance.now();setFinishedCount(0);
        try{
            for(const name of selected){
                if(cancel.current)throw Error("Export stopped between tables");
                const jobId=crypto.randomUUID();
                setProgress(`${name}: starting (${finished}/${selected.length} tables complete)`);
                const unlisten=await listen<CsvProgress>(format==='xlsx'?'dataforge-xlsx-progress':format==='csv'?'dataforge-csv-progress':'dataforge-text-progress',event=>{
                    if(event.payload.jobId===jobId)setProgress(`${name}: ${event.payload.rowsProcessed} rows · ${event.payload.bytesProcessed} bytes`);
                });
                try{
                    const result=await (format==='xlsx'?exportXlsx:format==='csv'?exportCsv:(input:Parameters<typeof exportText>[0])=>exportText(input,format))({connectionId,database:schema,table:name,columns:columns[name].filter(c=>chosen[name].includes(c)),destination:destination.trim(),headers,jobId});
                    finished++;rows+=BigInt(result.rowsProcessed);bytes+=BigInt(result.bytesProcessed);setFinishedCount(finished);setProgress(`${finished}/${selected.length} tables complete · ${name}: ${result.rowsProcessed} rows`);
                }finally{unlisten();}
            }
        }catch(e){failure=String(e)||'Export failed';setReady(false);}
        finally{setSummary({finished,rows:rows.toString(),bytes:bytes.toString(),seconds:(performance.now()-started)/1000,failure});running.current=false;setExecuting(false);setBusy(false);}
    }
    useEffect(()=>{
        let active=true;
        setBusy(true);
        db.mysqlTables(connectionId,schema).then(items=>{
            if(active){setTables(items);setSelected(items.includes(table)?[table]:[]);}
        }).catch(e=>{if(active)setError(String(e));}).finally(()=>{if(active)setBusy(false);});
        return ()=>{active=false;};
    },[connectionId,schema,table]);
    const close=()=>{if(!running.current&&!busy)onClose();};
    const toggleTable=(name:string,checked:boolean)=>{
        setSelected(old=>checked?[...old,name]:old.filter(n=>n!==name));
    };
    async function next(){
        if(busy)return;
        setError('');setReady(false);
        if(step===1){
            setBusy(true);
            try{
                const loaded:Record<string,string[]>=Object.create(null);
                const picked:Record<string,string[]>=Object.create(null);
                for(const name of selected){
                    const result=await executeQuery({connectionId,database:schema,sql:`SHOW FULL COLUMNS FROM ${q(schema)}.${q(name)}`,timeoutSeconds:60});
                    if(result.truncated||!result.rows.length)throw Error('Incomplete column metadata: '+name);
                    loaded[name]=result.rows.map(row=>{const value=metadataValue(result,row,'Field');if(!value)throw Error('Missing column name');return value;});
                    picked[name]=chosen[name]?.filter(c=>loaded[name].includes(c))??[...loaded[name]];
                }
                setColumns(loaded);setChosen(picked);setStep(2);
            }catch(e){setError(String(e));}finally{setBusy(false);}
        }else if(step===3){
            setBusy(true);
            try{
                for(const name of selected)await validateTransfer({connectionId,database:schema,table:name,direction:'export',format});
                setReady(true);setStep(4);
            }catch(e){setError(String(e));}finally{setBusy(false);}
        }else setStep(s=>s+1);
    }
    const canNext=!busy&&(step!==1||selected.length>0)&&(step!==2||selected.every(t=>!!chosen[t]?.length))&&(step!==3||!!destination.trim());
    return <Dialog open size="wide" title="Export Data" onClose={close} footer={executing?<><Button disabled={stopping} onClick={()=>{cancel.current=true;setStopping(true);}}>{stopping?"Stopping after current table…":"Stop after current table"}</Button><Button disabled>Exporting…</Button></>:summary?<><Button onClick={()=>void openFolder()}><FolderOpen size={14}/>Open Folder</Button><Button variant="primary" onClick={close}>Finish</Button></>:<>
        <Button onClick={close} disabled={busy}>Cancel</Button>
        <Button disabled={step===0||busy||!!summary} onClick={()=>{setError('');setReady(false);setStep(s=>s-1);}}>Back</Button>
        {step<4?<Button variant="primary" disabled={!canNext} onClick={()=>void next()}>Next</Button>:<Button variant="primary" disabled={!ready||busy||!!summary} onClick={()=>void startExport()}>{busy?'Exporting…':'Export'}</Button>}
    </>}>
        <TransferLayout steps={steps} step={step} schema={schema} direction="Export" state={executing?"running":summary?(summary.failure?"failed":"success"):"idle"}>
                {executing?<div className="df-export-summary" role="status"><div className="df-export-summary-heading"><Loader2 size={32} className="df-session-spinner"/><h3>Exporting {format.toUpperCase()} files…</h3><p>Keep this window open until export completes.</p></div><progress max={selected.length} value={finishedCount} aria-label="Tables completed"/><TransferMetrics items={[["Completed tables",String(finishedCount)],["Total tables",String(selected.length)],["Format",format.toUpperCase()],["Table progress",`${Math.floor(finishedCount/Math.max(1,selected.length)*100)}%`]]}/><p>{progress||'Preparing export…'}</p></div>:summary?<div className="df-export-summary" role="status">
                    <div className="df-export-summary-heading">
                        {summary.failure?<AlertTriangle size={36} className="df-export-failure-icon"/>:<CheckCircle2 size={36} className="df-export-success-icon"/>}
                        <h3>{summary.failure?(summary.finished?'Export partially completed':'Export failed'):'Export completed successfully'}</h3>
                        <p>{summary.failure?'Only confirmed files are included in the totals.':'All selected tables have been exported.'}</p>
                    </div>
                    <progress max={selected.length} value={summary.finished} aria-label="Tables completed"/>
                    <dl><dt>Format</dt><dd>{format.toUpperCase()}</dd><dt>Tables exported</dt><dd>{summary.finished} of {selected.length}</dd><dt>Records exported</dt><dd>{BigInt(summary.rows).toLocaleString()}</dd><dt>Total file size</dt><dd>{BigInt(summary.bytes).toLocaleString()} bytes</dd><dt>Elapsed time</dt><dd>{summary.seconds.toFixed(2)} seconds</dd><dt>Destination</dt><dd>{destination.trim()}</dd></dl>
                    {summary.failure&&<p role="alert">{summary.failure}. Check the destination before retrying.</p>}
                    {folderError&&<p role="alert">{folderError}</p>}
                </div>:<>
                {step===0&&<><h3>Select export format</h3><div className="df-export-formats">{formats.map(f=><Button key={f.value} aria-pressed={format===f.value} variant={format===f.value?'primary':'outline'} onClick={()=>{setDestination('');setFormat(f.value);}}><FormatIcon format={f.value}/><span><strong>{f.label}</strong><small>{f.description}</small></span></Button>)}</div></>}
                {step===1&&<><h3>Select tables</h3><div className="df-export-actions"><Button size="compact" onClick={()=>setSelected([...tables])} disabled={busy}>Select all</Button><Button size="compact" onClick={()=>setSelected([])} disabled={busy}>Clear</Button><span>{selected.length} selected</span></div><div className="df-export-list">{tables.map(t=><div key={t}><Checkbox size="compact" label={t} checked={selected.includes(t)} disabled={busy} onChange={e=>toggleTable(t,e.target.checked)}/></div>)}</div></>}
                {step===2&&<><h3>Select columns</h3><div className="df-export-list">{selected.map(t=><section key={t}><strong>{t}</strong>{columns[t]?.map(c=><div key={c}><Checkbox size="compact" label={c} checked={chosen[t]?.includes(c)??false} onChange={e=>{const checked=e.target.checked;setChosen(old=>({...old,[t]:checked?[...(old[t]??[]),c]:(old[t]??[]).filter(x=>x!==c)}));}}/></div>)}</section>)}</div></>}
                {step===3&&<><h3>Destination and options</h3><label>Destination folder (absolute path)<Input value={destination} onChange={e=>setDestination(e.target.value)} placeholder="C:\\Exports"/></label>{(format==='csv'||format==='xlsx')&&<Checkbox label="Include column headers" checked={headers} onChange={e=>setHeaders(e.target.checked)}/>}<p>Export files use table names encoded as hexadecimal to avoid unsafe filenames. Existing files are never overwritten.</p></>}
                {step===4&&<><h3>Review export configuration</h3><dl><dt>Format</dt><dd>{format.toUpperCase()}</dd><dt>Destination</dt><dd>{destination}</dd><dt>Tables</dt><dd>{selected.length}</dd>{(format==='csv'||format==='xlsx')&&<><dt>Headers</dt><dd>{headers?'Yes':'No'}</dd></>}</dl><div className="df-export-list">{selected.map(t=><section key={t}><strong>{t}</strong><p>{columns[t]?.filter(c=>chosen[t]?.includes(c)).join(', ')}</p></section>)}</div><p>{ready?'Ready to export.':'Configuration not validated.'}</p></>}
                {busy&&step===4&&<progress max={selected.length} value={finishedCount} aria-label="Tables completed"/>}{progress&&<p role="status">{progress}</p>}{busy&&!progress&&<p role="status">Loading metadata…</p>}{error&&<p role="alert">{error}</p>}</>}
        </TransferLayout>
    </Dialog>;
}
