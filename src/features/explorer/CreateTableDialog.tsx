import { confirmAction } from '../../components/ui/action-dialog';
import TableOptionsEditor from '../table-data/TableOptionsEditor';
import {emptyOptions,loadOptions,optionClauses,type OptionCatalog} from '../table-data/table-options';
import {metadataValue} from '../table-data/alter-table';
import {requireAdvancedVersion} from '../table-data/advanced-constraints';
import ForeignKeyDesigner from '../table-data/ForeignKeyDesigner';
import {foreignChanges,type ForeignKey} from '../table-data/foreign-keys';
import IndexDesigner from '../table-data/IndexDesigner';
import {indexChanges,type IndexDraft} from '../table-data/index-designer';
import './create-table-dialog.css';
import {useEffect,useId,useRef,useState} from 'react';
import {Button,Dialog,Input} from '../../components/ui';
import TableDesigner from '../table-data/TableDesigner';
import SchemaSqlPreview from '../table-data/SchemaSqlPreview';
import {createTableSql,type CreateColumn} from '../table-data/create-table';
import {executeQuery,type QueryResult} from '../query/query.service';
const empty:QueryResult={columns:[],rows:[],affectedRows:'0',lastInsertId:'0',elapsedMs:0,truncated:false};
export function CreateTableDialog({connectionId,schema,onClose,onDone}:{connectionId:string;schema:string;onClose:()=>void;onDone:()=>void}){
 const previewId=useId();
 const [options,setOptions]=useState(emptyOptions);const [catalog,setCatalog]=useState<OptionCatalog|null>(null);const [optionError,setOptionError]=useState('');
 useEffect(()=>{let active=true;loadOptions(sql=>executeQuery({connectionId,database:schema,sql,timeoutSeconds:60})).then(v=>{if(active)setCatalog(v);}).catch(e=>{if(active)setOptionError(String(e));});return()=>{active=false;};},[connectionId,schema]);
 const [keys,setKeys]=useState<ForeignKey[]>([]);
 const [indexes,setIndexes]=useState<IndexDraft[]>([]);
 const [tab,setTab]=useState('Fields');
 const [name,setName]=useState('');const [columns,setColumns]=useState<CreateColumn[]>([]);const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [uncertain,setUncertain]=useState(false);const lock=useRef(false);
 let sql='',validation='';try{const base=createTableSql(schema,name.trim(),columns);const extra=[...indexChanges([],indexes,columns.map(c=>c.name),columns.some(c=>c.primary)),...foreignChanges([],keys,columns.map(c=>c.name))].map(x=>x.slice(4));sql=extra.length?base.slice(0,-2)+',\n  '+extra.join(',\n  ')+'\n)':base;const opts=optionClauses(options,catalog);if(opts.length)sql+='\n'+opts.join('\n');}catch(e){sql='';validation=e instanceof Error?e.message:String(e);}
 const close=async()=>{if(!lock.current&&(!name&&!columns.length&&!indexes.length&&!keys.length&&JSON.stringify(options)===JSON.stringify(emptyOptions())||await confirmAction('Discard new table draft?')))onClose();};
 const save=async()=>{if(tab!=='SQL Preview'||lock.current||!sql||uncertain)return;if(!await confirmAction('Create this table in '+schema+'?'))return;lock.current=true;setBusy(true);setError('');try{if(columns.some(c=>c.generatedKind&&c.generatedKind!=='none'||c.defaultKind==='expression'||c.checkExpression?.trim())){const r=await executeQuery({connectionId,database:schema,sql:'SELECT VERSION() AS version',timeoutSeconds:60});if(r.truncated||!r.rows[0])throw Error('Unable to determine server version');const version=metadataValue(r,r.rows[0],'version')??'';for(const c of columns){if(c.generatedKind&&c.generatedKind!=='none')requireAdvancedVersion(version,'generated');if(c.defaultKind==='expression')requireAdvancedVersion(version,'default');if(c.checkExpression?.trim())requireAdvancedVersion(version,'check');}}await executeQuery({connectionId,database:schema,sql,timeoutSeconds:60});onDone();}catch(e){setError(String(e)+' — Refresh the table list to verify the outcome before retrying.');setUncertain(true);}finally{lock.current=false;setBusy(false);}};
 return <Dialog open size="workspace" title="Create Table" onClose={close} footer={<><Button disabled={busy} onClick={close}>Cancel</Button><Button variant="primary" disabled={tab!=='SQL Preview'||!sql||busy||uncertain} onClick={()=>void save()}>{busy?'Creating…':'Create Table'}</Button></>}><div className="df-create-table-form"><div className="df-create-table-context"><span className="df-create-table-schema">{schema}</span><label>Table name<Input size="compact" placeholder="Enter table name" value={name} disabled={busy} onChange={e=>setName(e.target.value)}/></label></div><div className="df-create-table-tabs" role="tablist" aria-label="Table design sections">{['Fields','Indexes','Foreign Keys','Options','SQL Preview'].map(t=><Button key={t} size="compact" variant="ghost" role="tab" aria-selected={tab===t} onClick={()=>setTab(t)}>{t}</Button>)}</div><div className="df-create-table-grid" hidden={tab!=='Fields'}><TableDesigner result={empty} onClose={close} onDraft={setColumns} creating disabled={busy}/></div>{tab==='SQL Preview'&&<SchemaSqlPreview tabId={`create-table-${previewId}`} sql={sql} validation={validation} summary={[`${columns.length} field(s)`,`${indexes.length} explicit index definition(s)`,`${keys.length} foreign key(s)`]}/>}{tab==='Indexes'&&<IndexDesigner indexes={indexes} onChange={setIndexes} fields={columns.map(c=>c.name).filter(Boolean)} disabled={busy||uncertain}/>} {tab==='Foreign Keys'&&<ForeignKeyDesigner connectionId={connectionId} schema={schema} keys={keys} onChange={setKeys} fields={columns.map(c=>c.name).filter(Boolean)} disabled={busy||uncertain}/>} {tab==='Options'&&<TableOptionsEditor value={options} onChange={setOptions} catalog={catalog} disabled={busy||uncertain} error={optionError}/>}{tab!=='SQL Preview'&&<div className="df-create-table-validation" role="status">{validation||'Ready to create table'}</div>}{error&&<p role="alert">{error}</p>}</div></Dialog>;
}
