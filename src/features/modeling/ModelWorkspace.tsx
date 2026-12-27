import {executeQuery} from '../query/query.service';
import {metadataSignature,verifyReviewedStep} from './model-safe-sync';
import {ModelHistory} from './model-history';
import {exportDiagram,type DiagramFormat} from './model-export';
import {parseModel,serializeModel,MAX_MODEL_BYTES} from './model-file';
import {ConfirmDialog} from '../../components/ui';
import {compareModel} from './model-sync';
import {planMigration} from './model-migration';
import ModelSqlPreview from './ModelSqlPreview';
import {generateModelSql} from './model-sql';
import ForwardEngineering from './ForwardEngineering';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ReactFlow, ReactFlowProvider, Background, Controls, MiniMap, Handle, Position, useNodesState, useEdgesState, useReactFlow, type Node, type NodeProps, type Edge, type Connection } from '@xyflow/react';
import { ArrowLeft, Plus, LayoutGrid, Maximize, Trash2 } from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { importModel, type Metadata } from './model-reverse';
import { Button, Input, Select } from '../../components/ui';
import '@xyflow/react/dist/style.css';
import './model-workspace.css';
import { arrangeModel, type LayoutDirection } from './model-layout';
import TableDesigner from './TableDesigner';
import RelationshipDesigner from './RelationshipDesigner';
import {validateForeignKey,type ForeignKey} from './model-relationships';
import {newTable,displayType,validateTable,type ModelTable} from './model-schema';
type TableNode = Node<ModelTable, 'table'>;
function TableCard({data,selected}:NodeProps<TableNode>){return <div className={'hex-model-table'+(selected?' selected':'')}><Handle type="target" position={Position.Left}/><strong>{data.name}</strong>{data.columns.map(c=><div key={c.id}>{c.primary?"PK · ":""}{c.name} · {displayType(c)}</div>)}<Handle type="source" position={Position.Right}/></div>}
const nodeTypes={table:TableCard};
type Props={onBack:()=>void;connections?:{id:string;name:string}[]};
function Designer({onBack,connections=[]}:Props){
 const [nodes,setNodes,onNodesChange]=useNodesState<TableNode>([]);
 const [edges,setEdges,onEdgesChange]=useEdgesState<Edge<ForeignKey>>([]);
 const [relationship,setRelationship]=useState<{source:string;target:string;id?:string}|null>(null);
 const child=nodes.find(n=>n.id===relationship?.source),parent=nodes.find(n=>n.id===relationship?.target);
 const [sequence,setSequence]=useState(1);
 const [name,setName]=useState('');
 const [error,setError]=useState('');
 const [sql,setSql]=useState<string|null>(null);
 const [comparison,setComparison]=useState<string|null>(null);
 const [migration,setMigration]=useState('');
 const [review,setReview]=useState<{source:string;schema:string;snapshot:string;signature:string;statement:string}|null>(null);
 const [syncing,setSyncing]=useState(false);
 const syncLock=useRef(false);
 const [comparing,setComparing]=useState(false);
 const [imported,setImported]=useState(false);
 const picker=useRef<HTMLInputElement>(null);
 const [pendingFile,setPendingFile]=useState<{model:ReturnType<typeof parseModel>;name:string}|null>(null);
 const [fileName,setFileName]=useState('');
 const [fileBusy,setFileBusy]=useState(false);
 const [fileStatus,setFileStatus]=useState('');
 const [exportFormat,setExportFormat]=useState<DiagramFormat>('svg');
 const [exporting,setExporting]=useState(false);
 const exportCurrent=async()=>{setExporting(true);setError('');try{await exportDiagram(getNodes(),getEdges(),exportFormat);if(alive.current)setFileStatus('Diagram download requested. Check your saved file.');}catch(e){if(alive.current)setError(String(e));}finally{if(alive.current)setExporting(false);}};
 const saveModel=()=>{try{const text=serializeModel(getNodes(),getEdges(),imported,warnings);if(new TextEncoder().encode(text).length>MAX_MODEL_BYTES)throw new Error('Model exceeds 16 MiB.');const url=URL.createObjectURL(new Blob([text],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=fileName||'database-model.hexmodel';document.body.appendChild(a);try{a.click();setFileStatus('Model download requested. Check your saved file.');setError('');}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}}catch(e){setError(String(e));}};
 const applyFile=(file:{model:ReturnType<typeof parseModel>;name:string})=>{fitPending.current=true;setNodes(file.model.nodes);setEdges(file.model.edges);setImported(file.model.imported);setWarnings(file.model.warnings);setSequence(file.model.nodes.length+1);setFileName(file.name);setPendingFile(null);setEditing(null);setRelationship(null);setSql(null);setComparison(null);setError('');setFileStatus('Opened '+file.name);};
 const openFile=async(file:File)=>{setFileBusy(true);setError('');try{if(file.size>MAX_MODEL_BYTES)throw new Error('Model exceeds 16 MiB.');const model=parseModel(await file.text());if(!alive.current)return;const next={model,name:file.name};if(getNodes().length||getEdges().length)setPendingFile(next);else applyFile(next);}catch(e){if(alive.current)setError('Unable to open model: '+String(e));}finally{if(alive.current)setFileBusy(false);}};

 const preview=()=>{setSql('');setError('');};
 const [editing,setEditing]=useState<string|null>(null);
 const edited=nodes.find(n=>n.id===editing);
 const selected=nodes.filter(n=>n.selected);
 const {fitView,screenToFlowPosition,getNodes,getEdges}=useReactFlow<TableNode,Edge<ForeignKey>>();
 const addTable=()=>{const label=name.trim()||`table_${sequence}`;const table=newTable(label);const issue=validateTable(table,nodes.map(n=>n.data.name));if(issue){setError(issue);return;}setError('');setNodes(old=>[...old,{id:crypto.randomUUID(),type:'table',position:screenToFlowPosition({x:260+sequence%5*30,y:180+sequence%5*30}),data:table}]);setSequence(n=>n+1);setName('');};
 const connect=useCallback((c:Connection)=>{setRelationship({source:c.source,target:c.target});},[]);
 const remove=()=>{const ids=new Set(nodes.filter(n=>n.selected).map(n=>n.id));setNodes(old=>old.filter(n=>!ids.has(n.id)));setEdges(old=>old.filter(e=>!e.selected&&!ids.has(e.source)&&!ids.has(e.target)));};
 const [source,setSource]=useState(''),[schemas,setSchemas]=useState<string[]>([]),[schema,setSchema]=useState(''),[importing,setImporting]=useState(false),[warnings,setWarnings]=useState<string[]>([]);
 useEffect(()=>{let active=true;setSchemas([]);setSchema('');if(source&&connections.some(c=>c.id===source))void invoke<{schemas:string[]}>('database_model_reverse',{connectionId:source,schema:null}).then(r=>{if(active)setSchemas(r.schemas);}).catch(()=>{if(active)setError('Unable to list databases.');});return()=>{active=false;};},[source,connections.map(c=>c.id).join('|')]);
 const reverse=async()=>{if(!source||!schema||nodes.length||edges.length||importing)return;setImporting(true);setError('');try{const data=await invoke<Metadata>('database_model_reverse',{connectionId:source,schema});const model=importModel(schema,data);if(!alive.current)return;if(getNodes().length||getEdges().length){setError('Diagram changed during import. Import cancelled.');return;}setWarnings(model.warnings);setImported(true);fitPending.current=true;setNodes(model.nodes);setEdges(model.edges);}catch(e){if(alive.current)setError(String(e));}finally{if(alive.current)setImporting(false);}};
 const compare=async()=>{if(comparing||importing||!source||!schema||!nodes.length)return;setReview(null);setMigration('');setComparison(null);setComparing(true);setError('');const snapshot=JSON.stringify([getNodes(),getEdges()]);try{const data=await invoke<Metadata>('database_model_reverse',{connectionId:source,schema});if(!alive.current)return;if(snapshot!==JSON.stringify([getNodes(),getEdges()]))throw new Error('Diagram changed during comparison. Retry.');const result=compareModel(getNodes(),getEdges(),data,schema);const plan=planMigration(getNodes(),getEdges(),data,schema);setMigration(plan.sql);if(plan.statements.length&&data.indexes&&!warnings.length)setReview({source,schema,snapshot,signature:metadataSignature(data),statement:plan.statements[0]});setComparison([`Target: ${schema}`, 'Review only — no database changes. Supported metadata only; review collations, checks, triggers and other unsupported properties separately.', ...(warnings.length?['Automatic synchronization disabled: imported model has warnings.']:[]), ...result.lines, result.lines.length?'':'No differences detected in supported fields.', '',plan.sql?'Proposed additive migration SQL:\n'+plan.sql:'No additive migration SQL proposed.'].join('\n'));}catch(e){if(alive.current)setError(String(e));}finally{if(alive.current)setComparing(false);}};
 const applyStep=async()=>{
  if(!review||syncLock.current||warnings.length)return;
  const r=review;syncLock.current=true;setSyncing(true);setReview(null);
  let attempted=false;
  try{
   const fresh=await invoke<Metadata>('database_model_reverse',{connectionId:r.source,schema:r.schema});
   if(!alive.current)throw Error('Workspace closed.');
   const plan=planMigration(getNodes(),getEdges(),fresh,r.schema);
   verifyReviewedStep(r,{source,schema,snapshot:JSON.stringify([getNodes(),getEdges()]),signature:metadataSignature(fresh),statement:plan.statements[0]??''});
   attempted=true;
   await executeQuery({connectionId:r.source,database:r.schema,sql:r.statement,timeoutSeconds:60});
   const after=await invoke<Metadata>('database_model_reverse',{connectionId:r.source,schema:r.schema});
   const result=compareModel(getNodes(),getEdges(),after,r.schema);
   if(alive.current){setMigration('');setComparison('Statement acknowledged by server. Remaining differences (supported fields only):\n'+result.lines.join('\n')+'\nCompare again before applying another statement.');}
  }catch(e){if(alive.current){setMigration('');setComparison((attempted?'Execution or verification failed. Database changes may have committed. Do not retry until fresh comparison. ':'No statement submitted. ')+String(e));}}
  finally{syncLock.current=false;if(alive.current)setSyncing(false);}
 };
 type Snapshot={nodes:TableNode[];edges:Edge<ForeignKey>[];imported:boolean;warnings:string[];fileName:string;sequence:number};
 const history=useRef(new ModelHistory<Snapshot>({nodes:[],edges:[],imported:false,warnings:[],fileName:'',sequence:1},(a,b)=>JSON.stringify(a)===JSON.stringify(b)));
 const [,refreshHistory]=useState(0);
 const restoring=useRef(false);
 useLayoutEffect(()=>{
   if(restoring.current){restoring.current=false;return;}
   if(nodes.some(n=>n.dragging))return;
   const snapshot:Snapshot={nodes:nodes.map(({id,type,position,data})=>({id,type,position:{...position},data})),edges:edges.map(({id,source,target,type,label,data,sourceHandle,targetHandle})=>({id,source,target,type,label,data,sourceHandle,targetHandle})),imported,warnings,fileName,sequence};
   if(history.current.record(snapshot))refreshHistory(v=>v+1);
 },[nodes,edges,imported,warnings,fileName,sequence]);
 const restoreHistory=(redo:boolean)=>{
   const snapshot=redo?history.current.redo():history.current.undo();if(!snapshot)return;
   restoring.current=true;setNodes(snapshot.nodes);setEdges(snapshot.edges);setImported(snapshot.imported);setWarnings(snapshot.warnings);setFileName(snapshot.fileName);setSequence(snapshot.sequence);setEditing(null);setRelationship(null);setError('');setFileStatus('');refreshHistory(v=>v+1);
 };
 const validateModel=()=>{
   const issues:string[]=[];
   if(!nodes.length)issues.push('Add at least one table.');
   for(const n of nodes){try{generateModelSql([n],[]);}catch(e){issues.push(`${n.data.name}: ${e instanceof Error?e.message:String(e)}`);}}
   if(nodes.length){try{generateModelSql(nodes,edges);}catch(e){const message=e instanceof Error?e.message:String(e);if(!issues.some(i=>i.endsWith(message)))issues.push(message);}}
   setComparison(['Model validation — offline checks only.',issues.length?`${issues.length} issue(s) detected:`:'No issues detected by supported SQL generator checks.',...issues,...(warnings.length?['','Import warnings — model may be incomplete:',...warnings]:[]),'','Server compatibility and unsupported schema attributes require manual review.'].join('\n'));
 };
 const [direction,setDirection]=useState<LayoutDirection>('RIGHT');
 const [arranging,setArranging]=useState(false);
 const busy=useRef(false);
 const fitPending=useRef(false);
 const alive=useRef(true);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>{if(!fitPending.current)return;fitPending.current=false;const frame=requestAnimationFrame(()=>void fitView({padding:.2}));return()=>cancelAnimationFrame(frame);},[nodes,fitView]);
 const layout=async()=>{
   if(busy.current||!nodes.length)return;
   busy.current=true;setArranging(true);setError('');
   const signature=()=>JSON.stringify([getNodes().map(n=>[n.id,n.position,n.measured,n.data]),getEdges().map(e=>[e.id,e.source,e.target,e.data])]);
   const before=signature();
   try{
     const positions=await arrangeModel(getNodes().map(n=>({id:n.id,width:n.measured?.width||200,height:n.measured?.height||40+n.data.columns.length*30})),getEdges(),direction);
     if(!alive.current)return;
     if(signature()!==before){setError('Diagram changed during arrangement. Please try again.');return;}
     fitPending.current=true;
     setNodes(old=>old.map(n=>({...n,position:positions.get(n.id)??n.position})));
   }catch{if(alive.current)setError('Unable to arrange the diagram. Existing positions were preserved.');}
   finally{busy.current=false;if(alive.current)setArranging(false);}
 };

 return <section className="hex-model"><header><Button size="compact" onClick={onBack}><ArrowLeft size={14}/>Hide</Button><strong>Database Model</strong><span className="hex-model-spacer"/><span>{fileName||"Local draft"}</span></header><div className="hex-model-toolbar"><input ref={picker} type="file" accept=".hexmodel" hidden onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value="";if(f)void openFile(f);}}/><Button size="compact" disabled={fileBusy||importing||comparing||arranging} onClick={()=>picker.current?.click()}>Open model</Button><Button size="compact" disabled={fileBusy||importing||arranging||!nodes.length} onClick={saveModel}>Save model</Button><Input size="compact" aria-label="Table name" placeholder="Table name" value={name} maxLength={64} onChange={e=>setName(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')addTable();}}/><Button size="compact" onClick={addTable}><Plus size={14}/>Add table</Button><Button size="compact" disabled={selected.length!==1} onClick={()=>setEditing(selected[0].id)}>Edit table</Button><Select size="compact" label="Layout direction" value={direction} disabled={arranging} options={[{value:'RIGHT',label:'Horizontal'},{value:'DOWN',label:'Vertical'}]} onChange={value=>setDirection(value==='DOWN'?'DOWN':'RIGHT')}/><Button size="compact" disabled={!nodes.length||arranging} onClick={()=>void layout()}><LayoutGrid size={14}/>{arranging?'Arranging…':'Arrange'}</Button><Button size="compact" disabled={!nodes.length} onClick={()=>void fitView({padding:.2})}><Maximize size={14}/>Fit</Button><Button size="compact" disabled={!nodes.some(n=>n.selected)&&!edges.some(e=>e.selected)} onClick={remove}><Trash2 size={14}/>Remove selected</Button><Button size="compact" disabled={!history.current.canUndo||importing||arranging||fileBusy||comparing||nodes.some(n=>n.dragging)} onClick={()=>restoreHistory(false)}>Undo</Button><Button size="compact" disabled={!history.current.canRedo||importing||arranging||fileBusy||comparing||nodes.some(n=>n.dragging)} onClick={()=>restoreHistory(true)}>Redo</Button><Button size="compact" onClick={validateModel}>Validate model</Button><Button size="compact" disabled={!nodes.length||importing} onClick={preview}>Generate SQL</Button><Select size="compact" label="Export format" value={exportFormat} options={[{value:"svg",label:"SVG"},{value:"png",label:"PNG"},{value:"pdf",label:"PDF"}]} onChange={v=>setExportFormat(v==="png"||v==="pdf"?v:"svg")}/><Button size="compact" disabled={!nodes.length||exporting||importing||arranging} onClick={()=>void exportCurrent()}>{exporting?"Exporting…":"Export diagram"}</Button>{error&&<span role="alert">{error}</span>}</div><div className="hex-model-toolbar"><Select size="compact" label="Import connection" value={source} disabled={importing||comparing} options={[{value:'',label:'Select connection'},...connections.map(c=>({value:c.id,label:c.name}))]} onChange={setSource}/><Select size="compact" label="Import database" value={schema} disabled={importing||comparing} options={[{value:'',label:'Select database'},...schemas.map(s=>({value:s,label:s}))]} onChange={setSchema}/><Button size="compact" disabled={importing||!schema||!connections.some(c=>c.id===source)||!!nodes.length||!!edges.length} onClick={()=>void reverse()}>{importing?'Importing…':'Reverse engineer'}</Button><Button size="compact" disabled={comparing||importing||!schema||!nodes.length||!connections.some(c=>c.id===source)} onClick={()=>void compare()}>{comparing?'Comparing…':'Compare model'}</Button><small>Import into an empty diagram only.</small></div>{warnings.length>0&&<details style={{maxHeight:120,overflow:'auto'}}><summary>{warnings.length} import warnings — partial model</summary>{warnings.map((w,i)=><div key={i}>{w}</div>)}</details>}<div className="hex-model-canvas"><ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} onConnect={connect} onEdgeDoubleClick={(_,e)=>setRelationship({source:e.source,target:e.target,id:e.id})} onNodeDoubleClick={(_,n)=>setEditing(n.id)} deleteKeyCode={null} minZoom={.15} maxZoom={2} fitView><Background gap={20}/><Controls/><MiniMap pannable zoomable/></ReactFlow>{!nodes.length&&<div className="hex-model-empty">Add a table to start your diagram.</div>}</div><footer>{nodes.length} tables · {edges.length} foreign keys · Local model{fileStatus&&<span role="status"> · {fileStatus}</span>}</footer>{pendingFile&&<ConfirmDialog open title="Replace current model?" message="Opening this file replaces the current diagram. Save your current work first if needed." onClose={()=>setPendingFile(null)} onConfirm={()=>applyFile(pendingFile)}/> }{edited&&<TableDesigner key={edited.id} table={edited.data} otherNames={nodes.filter(n=>n.id!==edited.id).map(n=>n.data.name)} onClose={()=>setEditing(null)} onSave={data=>{for(const e of edges.filter(e=>e.source===edited.id||e.target===edited.id)){const c=e.source===edited.id?data:nodes.find(n=>n.id===e.source)?.data;const p=e.target===edited.id?data:nodes.find(n=>n.id===e.target)?.data;if(c&&p&&e.data&&validateForeignKey(e.data,c,p,[])){setError(`Edit or remove foreign key ${e.data.name} before changing its columns.`);setEditing(null);return;}}setError('');setNodes(old=>old.map(n=>n.id===edited.id?{...n,data}:n));setEditing(null);}}/>}{relationship&&child&&parent&&<RelationshipDesigner key={relationship.id??`${child.id}-${parent.id}`} child={child.data} parent={parent.data} initial={edges.find(e=>e.id===relationship.id)?.data} names={edges.filter(e=>e.id!==relationship.id).flatMap(e=>e.data?[e.data.name]:[])} onClose={()=>setRelationship(null)} onSave={data=>{const edge:Edge<ForeignKey>={id:relationship.id??crypto.randomUUID(),source:child.id,target:parent.id,type:'smoothstep',label:data.name,data};setEdges(old=>relationship.id?old.map(e=>e.id===relationship.id?edge:e):[...old,edge]);setRelationship(null);}}/>}{comparison!==null&&<ModelSqlPreview title={comparison.startsWith("Model validation")?"Model validation":"Model comparison"} sql={comparison} exportSql={comparison.startsWith("Model validation")?undefined:migration} imported={false} onClose={()=>{if(!syncLock.current){setComparison(null);setReview(null);setMigration('');}}} step={comparison.startsWith("Target:")?review?.statement:undefined} target={review?`${connections.find(c=>c.id===review.source)?.name??review.source} / ${review.schema}`:undefined} busy={syncing} onApply={()=>void applyStep()}/>}{sql!==null&&<ForwardEngineering tables={nodes} relations={edges} imported={imported} onClose={()=>setSql(null)}/>}</section>;
}
export default function ModelWorkspace(props:Props){return <ReactFlowProvider><Designer {...props}/></ReactFlowProvider>}
