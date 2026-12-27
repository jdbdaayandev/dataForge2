import { useEffect, useState, useMemo, useRef, useLayoutEffect } from 'react';
import { ReactFlow, Background, Controls, Handle, Position, type Connection, useNodesState, type Node, type NodeProps } from '@xyflow/react';
import { invoke } from '@tauri-apps/api/core';
import Editor from '@monaco-editor/react';
import { SQL_THEME, syncSqlTheme } from '../query/monacoSetup';
import { Database, Workflow, KeyRound, X, Play, Square, Copy, ExternalLink, RefreshCw, Save, FolderOpen, LayoutGrid, PanelLeft, ChevronDown, ChevronUp, Eye, EyeOff } from 'lucide-react';
import { Button, Select, Input, Checkbox } from '../../components/ui';
import '@xyflow/react/dist/style.css';
import './query-builder.css';
import {readTables,foreignJoins,type Join,type JoinType,type Table,type Metadata} from './query-design';
import {operators,type Filter,type Operator} from './query-filters';
import {aggregates,defaultField,emptyOptions,fieldKey,type FieldOption} from './query-options';
import {readDesigns,writeDesigns,type SavedDesign} from './saved-designs';
import {compileQuery} from './query-compile';
import {useQueryRuns} from '../query/useQueryRuns';
import QueryResultPanel from '../query/QueryResultPanel';
import {analyzeQuery} from '../guardian/guardian.service';
import {policyBlock,readEnvironment} from '../guardian/environment';
import {recordActivity} from '../guardian/recovery';
import type {QueryInput} from '../query/query.service';
import type {WorkspaceTab} from '../workspace/useWorkspace';
import '../query/query-execution.css';
import '../query/sql-script.css';
type TableNode=Node<{table:Table; selected:string[]; toggle:(column:string)=>void; remove:()=>void},'queryTable'>;
function TableCard({data}:NodeProps<TableNode>){return <div className="hex-qb-table"><header><Database size={13}/><strong>{data.table.name}</strong><button type="button" className="nodrag" aria-label={'Remove '+data.table.name} onClick={data.remove}><X size={13}/></button></header><div className="hex-qb-columns nodrag nowheel">{data.table.columns.map(c=><div key={c.name} className="hex-qb-column"><Handle type="target" position={Position.Left} id={c.name}/><Handle type="source" position={Position.Right} id={c.name}/><Checkbox size="compact" aria-label={'Select '+c.name} checked={data.selected.includes(c.name)} onChange={()=>data.toggle(c.name)}/>{c.primary&&<KeyRound size={12}/>}<span title={c.name}>{c.name}</span><small title={c.type}>{c.type}</small></div>)}</div></div>}
const nodeTypes={queryTable:TableCard};

type Props = { connectionNames?: Record<string,string>; onOpenQuery:(connectionId:string,database:string,sql:string)=>void };
export default function QueryBuilderWorkspace({connectionNames={},onOpenQuery}:Props) {
  const [config,setConfig]=useState<'Columns'|'Joins'|'Filters'|'Grouping'|'Sorting'|'Options'>('Columns');
  const [output,setOutput]=useState<'SQL Preview'|'Results'>('SQL Preview');
  const [showTables,setShowTables]=useState(true);
  const [showConfig,setShowConfig]=useState(true);
  const [showOutput,setShowOutput]=useState(false);
  const [outputHeight,setOutputHeight]=useState(240);
  const togglePreview=()=>{setMaximized(false);if(showOutput&&output==='SQL Preview'){setShowOutput(false);}else{setOutput('SQL Preview');setShowOutput(true);}};
  const [showSaved,setShowSaved]=useState(false);
  useLayoutEffect(()=>{syncSqlTheme();const observer=new MutationObserver(syncSqlTheme);observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});return()=>observer.disconnect();},[]);
  const [source,setSource]=useState('');
  const [schema,setSchema]=useState('');
  const [schemas,setSchemas]=useState<string[]>([]);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState('');
  const [revision,setRevision]=useState(0);
  const [tables,setTables]=useState<Table[]>([]);
  const [search,setSearch]=useState('');
  const [selected,setSelected]=useState<Record<string,string[]>>({});
  const [nodes,setNodes,onNodesChange]=useNodesState<TableNode>([]);
  const [options,setOptions]=useState(emptyOptions);
  const [filters,setFilters]=useState<Filter[]>([]);
  const [joins,setJoins]=useState<Join[]>([]);
  const [foreign,setForeign]=useState<Join[]>([]);
  const [reading,setReading]=useState(false);
  const available=Object.prototype.hasOwnProperty.call(connectionNames,source);
  useEffect(()=>{
    let active=true;
    setSchemas([]);setSchema('');setError('');setLoading(false);
    if(source&&available){
      setLoading(true);
      void invoke<{schemas:string[]}>('database_model_reverse',{connectionId:source,schema:null})
        .then(result=>{if(active)setSchemas(result.schemas);})
        .catch(()=>{if(active)setError('Unable to list databases. Check the connection and retry.');})
        .finally(()=>{if(active)setLoading(false);});
    }
    return()=>{active=false;};
  },[source,available,revision]);
  useEffect(()=>{
    let active=true;
    setTables([]);setOptions(emptyOptions());setFilters([]);setJoins([]);setForeign([]);setNodes([]);setSelected({});setSearch('');setReading(false);
    if(source&&schema&&available){setReading(true);setError('');
      void invoke<Metadata>('database_model_reverse',{connectionId:source,schema})
        .then(meta=>{if(active){setTables(readTables(meta));setForeign(foreignJoins(meta,schema));}})
        .catch(()=>{if(active)setError('Unable to read table metadata.');})
        .finally(()=>{if(active)setReading(false);});}
    return()=>{active=false;};
  },[source,schema,available,revision,setNodes]);
  const [designs,setDesigns]=useState<SavedDesign[]>([]);
  const [designId,setDesignId]=useState('');
  const [designName,setDesignName]=useState('');
  const [designMessage,setDesignMessage]=useState('');
  const [storageReady,setStorageReady]=useState(false);
  useEffect(()=>{try{setDesigns(readDesigns());setStorageReady(true);}catch(e){setDesignMessage(String(e));}},[]);
  const persist=(next:SavedDesign[])=>{try{writeDesigns(next);setDesigns(next);return true;}catch(e){setDesignMessage(String(e));return false;}};
  const saveDesign=(duplicate=false)=>{
    const name=designName.trim();if(!name||name.length>100||!source||!schema||!nodes.length)return;
    const id=duplicate||!designId?crypto.randomUUID():designId;
    const item:SavedDesign={id,name,source,schema,nodes:nodes.map(n=>({id:n.id,position:n.position})),selected,joins,filters,options};
    if(persist([...designs.filter(d=>d.id!==id),item])){setDesignId(id);setDesignMessage('Design saved locally.');}
  };
  const loadDesign=()=>{
    const d=designs.find(x=>x.id===designId);if(!d)return;
    if(d.source!==source||d.schema!==schema){setDesignMessage('Select the saved connection and database first.');return;}
    if(d.nodes.some(n=>!tables.some(t=>t.name===n.id))){setDesignMessage('A saved table no longer exists.');return;}
    const restored=d.nodes.map(n=>({id:n.id,type:'queryTable' as const,position:n.position,data:{table:tables.find(t=>t.name===n.id)!,selected:[],toggle:()=>{},remove:()=>{}}}));
    const check=compileQuery(schema,restored.map(n=>n.data.table),d.selected,d.joins,d.filters,d.options);
    if(!check.valid){setDesignMessage('Cannot load: '+check.sql);return;}
    if(nodes.length&&!window.confirm('Replace the current query design?'))return;
    setNodes(restored);setSelected(d.selected);setJoins(d.joins);setFilters(d.filters);setOptions(d.options);setDesignName(d.name);setDesignMessage('Design loaded.');
  };
  useEffect(()=>{setDesignId('');setDesignName('');},[source,schema,revision]);
  const add=(table:Table)=>{if(nodes.some(n=>n.id===table.name)||nodes.length>=20)return;
    setNodes(old=>[...old,{id:table.name,type:'queryTable',position:{x:40+(old.length%3)*280,y:40+Math.floor(old.length/3)*260},data:{table,selected:[],toggle:()=>{},remove:()=>{}}}]);};
  const displayed=nodes.map(n=>({...n,data:{...n.data,selected:selected[n.id]??[],toggle:(column:string)=>setSelected(old=>{const current=old[n.id]??[];return {...old,[n.id]:current.includes(column)?current.filter(c=>c!==column):[...current,column]};}),remove:()=>{setNodes(old=>old.filter(x=>x.id!==n.id));setOptions(old=>({...old,fields:Object.fromEntries(Object.entries(old.fields).filter(([key])=>!n.data.table.columns.some(c=>fieldKey(n.id,c.name)===key)))}));setFilters(old=>old.filter(f=>f.table!==n.id));setJoins(old=>old.filter(j=>j.from!==n.id&&j.to!==n.id));setSelected(old=>{const next={...old};delete next[n.id];return next;});}}}));
  const addJoin=(j:Join)=>setJoins(old=>{
    if(j.from===j.to||!nodes.some(n=>n.id===j.from&&n.data.table.columns.some(c=>c.name===j.left))||!nodes.some(n=>n.id===j.to&&n.data.table.columns.some(c=>c.name===j.right)))return old;
    const reachable=new Set([j.from]);let changed=true;while(changed){changed=false;for(const e of old){if(reachable.has(e.from)!==reachable.has(e.to)){reachable.add(e.from);reachable.add(e.to);changed=true;}}}return reachable.has(j.to)?old:[...old,j];});
  const connect=(c:Connection)=>{if(c.sourceHandle&&c.targetHandle)addJoin({id:JSON.stringify([c.source,c.sourceHandle,c.target,c.targetHandle]),from:c.source,to:c.target,left:c.sourceHandle,right:c.targetHandle,type:'INNER'});};
  const activeTables=nodes.map(n=>n.data.table);
  const {sql,valid}=compileQuery(schema,activeTables,selected,joins,filters,options);
  const runId='visual-builder';
  const runTabs=useMemo<WorkspaceTab[]>(()=>[{id:runId,kind:'query',title:'Visual Query',sql:'',connectionId:null,database:null}],[]);
  const runs=useQueryRuns(runTabs);
  const result=runs.states[runId];
  const [checking,setChecking]=useState(false);
  const [notice,setNotice]=useState('');
  const [maximized,setMaximized]=useState(false);
  const lock=useRef(false);
  const current=useRef({source,schema,sql,available});
  current.current={source,schema,sql,available};
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const busy=checking||result?.status==='running';
  const ready=available&&!!schema&&valid&&!reading&&!loading;
  async function execute(input:QueryInput){
    if(lock.current||busy||!ready)return;
    lock.current=true;setChecking(true);setNotice('');
    try{
      const assessment=await analyzeQuery(input.sql);
      const now=current.current;
      if(!mounted.current||!now.available||now.source!==input.connectionId||now.schema!==input.database||now.sql!==input.sql)return;
      const blocked=policyBlock(readEnvironment(input.connectionId),assessment);
      if(blocked){recordActivity(assessment,'policy-blocked');throw new Error(blocked);}
      if(!assessment.analysisComplete||assessment.statementKind!=='SELECT'||assessment.risk!=='low'||assessment.requiresConfirmation)throw new Error('Guardian requires review. Open this SQL in the query editor to continue.');
      recordActivity(assessment,'low-risk-run');
      await runs.run(runId,input);
    }catch(e){if(mounted.current)setNotice(e instanceof Error?e.message:String(e));}
    finally{lock.current=false;if(mounted.current)setChecking(false);}
  }
  const matching=available&&!!result?.input&&result.input.sql===sql&&result.input.connectionId===source&&result.input.database===schema;
  const runQuery=()=>{setMaximized(false);setOutput('Results');setShowOutput(true);void execute({connectionId:source,database:schema,sql,page:1,limit:1000,resultLimit:1000,timeoutSeconds:60});};
  const copySql=async()=>{try{await navigator.clipboard.writeText(sql);setNotice('SQL copied.');}catch{setNotice('Clipboard unavailable. Open in Query Editor instead.');}};
  const fieldPatch=(key:string,change:Partial<FieldOption>)=>setOptions(old=>({...old,fields:{...old.fields,[key]:{...defaultField,...old.fields[key],...change}}}));
  const patch=(id:string,change:Partial<Filter>)=>setFilters(old=>old.map(f=>f.id===id?{...f,...change}:f));
  return <section className="hex-query-builder">
      <header className="hex-qb-toolbar">
        <Select size="compact" disabled={busy} label="Connection" value={available?source:''} options={[{value:'',label:'Select connection'},...Object.entries(connectionNames).map(([value,label])=>({value,label}))]} onChange={value=>{setSchema('');setSchemas([]);setSource(value);}}/>
        <Select size="compact" label="Database" value={schema} disabled={busy||!available||loading} options={[{value:'',label:'Select database'},...schemas.map(value=>({value,label:value}))]} onChange={setSchema}/>
        <Button size="compact" disabled={busy||!available||loading} onClick={()=>setRevision(v=>v+1)} title="Refresh databases" aria-label="Refresh databases"><RefreshCw/></Button>
        {loading&&<span role="status">Reading databases…</span>}
        <span className="hex-qb-spacer"/>
        <Button size="compact" variant="ghost" aria-pressed={showSaved} disabled={busy} onClick={()=>setShowSaved(v=>!v)}><FolderOpen/> Designs <ChevronDown/></Button>
        <Button size="compact" variant="ghost" aria-pressed={showOutput&&output==='SQL Preview'} onClick={togglePreview}>{showOutput&&output==='SQL Preview'?<EyeOff/>:<Eye/>} {showOutput&&output==='SQL Preview'?'Hide SQL':'Show SQL'}</Button>
        {result&&<Button size="compact" variant="ghost" aria-pressed={showOutput&&output==='Results'} onClick={()=>{setMaximized(false);if(showOutput&&output==='Results')setShowOutput(false);else{setOutput('Results');setShowOutput(true);}}}>Results</Button>}
        <Button size="compact" variant="primary" disabled={!ready||busy} onClick={runQuery}><Play/> Execute</Button>
        <Button size="compact" disabled={result?.status!=='running'||result.cancelling} onClick={()=>void runs.stop(runId)}><Square/> Stop</Button>
      </header>
      <div className="hex-qb-saved" hidden={!showSaved||maximized} inert={busy}>
        <Select size="compact" label="Saved designs" value={designId} options={[{value:'',label:'New design'},...designs.map(d=>({value:d.id,label:d.name+' · '+d.schema}))]} onChange={id=>{setDesignId(id);setDesignName(designs.find(d=>d.id===id)?.name??'');}}/>
        <Input size="compact" aria-label="Design name" placeholder="Design name" value={designName} onChange={e=>setDesignName(e.target.value)}/>
        <Button size="compact" disabled={!storageReady||!designId||reading||loading} onClick={loadDesign}>Load</Button>
        <Button size="compact" disabled={!storageReady||!ready||!designName.trim()||designName.trim().length>100} onClick={()=>{if(!designId||window.confirm('Replace saved design with current canvas?'))saveDesign();}}><Save/> Save</Button>
        <Button size="compact" disabled={!storageReady||!ready||!designName.trim()||designName.trim().length>100} onClick={()=>saveDesign(true)}>Save as copy</Button>
        <Button size="compact" disabled={!storageReady||!designId} onClick={()=>{if(window.confirm('Delete saved design?')&&persist(designs.filter(d=>d.id!==designId))){setDesignId('');setDesignName('');setDesignMessage('Design deleted.');}}}>Delete</Button>
        {designMessage&&<span role="status">{designMessage}</span>}
      </div>
      <div className="hex-qb-design" hidden={maximized} inert={busy}>
      {error&&<p role="alert" className="hex-qb-error">{error}</p>}
      <div className="hex-qb-main">
        <aside className="hex-qb-sidebar" hidden={!showTables}><h3><Database size={14}/> Tables</h3><Input size="compact" aria-label="Search tables" placeholder="Search tables…" value={search} onChange={e=>setSearch(e.target.value)}/>{reading?<p>Reading tables…</p>:!schema?<p>Select a connection and database.</p>:<div className="hex-qb-table-list">{tables.filter(t=>t.name.toLowerCase().includes(search.toLowerCase())).map(t=><Button key={t.name} variant="ghost" size="compact" disabled={nodes.some(n=>n.id===t.name)||nodes.length>=20} onClick={()=>add(t)}><Database/>{t.name}</Button>)}</div>}</aside>
        <div className="hex-qb-canvas"><div className="hex-qb-canvas-tools"><Button size="compact" variant="outline" aria-pressed={showTables} title="Toggle tables" onClick={()=>setShowTables(v=>!v)}><PanelLeft/></Button><Button size="compact" variant="outline" disabled={!nodes.length} onClick={()=>setNodes(old=>old.map((n,index)=>({...n,position:{x:40+(index%3)*280,y:40+Math.floor(index/3)*300}})))}><LayoutGrid/> Auto layout</Button><Button size="compact" variant="outline" disabled={!nodes.length} onClick={()=>{if(window.confirm('Clear current query design?')){setNodes([]);setSelected({});setJoins([]);setFilters([]);setOptions(emptyOptions());}}}>Clear</Button></div><ReactFlow nodes={displayed} nodeTypes={nodeTypes} onNodesChange={onNodesChange} onConnect={connect} edges={joins.map(j=>({id:j.id,source:j.from,target:j.to,sourceHandle:j.left,targetHandle:j.right,label:j.type,style:{stroke:'var(--app-primary)'}}))} deleteKeyCode={null} minZoom={0.15} maxZoom={2} proOptions={{hideAttribution:false}}><Background gap={20}/><Controls showInteractive={false}/></ReactFlow>{!nodes.length&&<div className="hex-qb-empty"><Workflow size={28}/><strong>Query design canvas</strong><span>Select a table from the sidebar.</span></div>}</div>
      </div>
      <section className="hex-qb-config">
        <div className="hex-qb-tabs" aria-label="Query configuration">
          {(['Columns','Joins','Filters','Grouping','Sorting','Options'] as const).map(tab=><Button key={tab} size="compact" variant="ghost" aria-pressed={config===tab&&showConfig} onClick={()=>{setConfig(tab);setShowConfig(true);}}>{tab}{tab==='Joins'?` (${joins.length})`:tab==='Filters'?` (${filters.length})`:''}</Button>)}
          <span className="hex-qb-spacer"/><Button size="compact" variant="ghost" aria-label={showConfig?'Hide configuration':'Show configuration'} aria-expanded={showConfig} onClick={()=>setShowConfig(v=>!v)}>{showConfig?<ChevronDown/>:<ChevronUp/>}</Button>
        </div>
        <div className="hex-qb-config-body" hidden={!showConfig}>
      <div className="hex-qb-joins" hidden={config!=='Joins'}><span>Drag from a right column handle to a left handle. Add tables before selecting a foreign key.</span>{foreign.filter(j=>nodes.some(n=>n.id===j.from)&&nodes.some(n=>n.id===j.to)).map(j=><Button key={j.id} size="compact" onClick={()=>addJoin(j)}>Add FK: {j.from}.{j.left} → {j.to}.{j.right}</Button>)}{joins.map(j=><div className="hex-qb-join" key={j.id}><span>{j.from}.{j.left} = {j.to}.{j.right}</span><Select size="compact" label="JOIN type" value={j.type} options={['INNER','LEFT','RIGHT'].map(value=>({value,label:value+' JOIN'}))} onChange={value=>setJoins(old=>old.map(e=>e.id===j.id?{...e,type:value as JoinType}:e))}/><Button size="compact" onClick={()=>setJoins(old=>old.filter(e=>e.id!==j.id))}>Remove</Button></div>)}</div>
      <div className="hex-qb-filters" hidden={config!=='Filters'}>
        <Button size="compact" disabled={!activeTables.some(t=>t.columns.length)||filters.length>=50} onClick={()=>{const t=activeTables.find(t=>t.columns.length);if(t)setFilters(old=>[...old,{id:crypto.randomUUID(),table:t.name,column:t.columns[0].name,operator:'=',connector:'AND',value:'',second:'',kind:'text'}]);}}>Add condition</Button>
        <span> Conditions combine from top to bottom, left to right.</span>
        {filters.map((f,i)=><div className="hex-qb-filter" key={f.id}>
          {i>0&&<Select size="compact" label="Connector" value={f.connector} options={['AND','OR'].map(value=>({value,label:value}))} onChange={value=>patch(f.id,{connector:value as Filter['connector']})}/>}
          <Select size="compact" label="Table" value={f.table} options={activeTables.filter(t=>t.columns.length).map(t=>({value:t.name,label:t.name}))} onChange={value=>patch(f.id,{table:value,column:activeTables.find(t=>t.name===value)?.columns[0]?.name??''})}/>
          <Select size="compact" label="Column" value={f.column} options={(activeTables.find(t=>t.name===f.table)?.columns??[]).map(c=>({value:c.name,label:c.name}))} onChange={value=>patch(f.id,{column:value})}/>
          <Select size="compact" label="Operator" value={f.operator} options={operators.map(value=>({value,label:value}))} onChange={value=>patch(f.id,{operator:value as Operator})}/>
          {!f.operator.startsWith('IS ')&&<><Select size="compact" label="Value type" value={f.kind} options={['text','number'].map(value=>({value,label:value}))} onChange={value=>patch(f.id,{kind:value as Filter['kind']})}/>{f.operator==='IN'?<textarea aria-label="IN values, one per line" placeholder="One value per line" value={f.value} onChange={e=>patch(f.id,{value:e.target.value})}/>:<Input size="compact" aria-label="Filter value" value={f.value} onChange={e=>patch(f.id,{value:e.target.value})}/>} {f.operator==='BETWEEN'&&<Input size="compact" aria-label="Upper bound" value={f.second} onChange={e=>patch(f.id,{second:e.target.value})}/>}</>}
          <Button size="compact" onClick={()=>setFilters(old=>old.filter(x=>x.id!==f.id))}>Remove</Button>
        </div>)}
      </div>        <div className="hex-qb-fields" hidden={!['Columns','Grouping','Sorting'].includes(config)}>
          {!Object.values(selected).some(v=>v.length)&&<p className="hex-qb-hint">Select columns on the canvas to configure them here.</p>}
        {activeTables.flatMap(t=>t.columns.filter(c=>(selected[t.name]??[]).includes(c.name)).map(c=>{const key=fieldKey(t.name,c.name);const f=options.fields[key]??defaultField;return <div className="hex-qb-field-row" key={key}>
          <span className="hex-qb-field-name" title={t.name+'.'+c.name}>{t.name}.{c.name}</span>
          {config==='Columns'&&<><Select size="compact" label="Aggregate" value={f.aggregate} options={aggregates.map(value=>({value,label:value||'None'}))} onChange={value=>fieldPatch(key,{aggregate:value as FieldOption['aggregate'],group:false,having:''})}/>
          </>}{config==='Grouping'&&<><Checkbox size="compact" aria-label="Group by" checked={f.group} disabled={!!f.aggregate} onChange={()=>fieldPatch(key,{group:!f.group})}/><span>Group by</span>{f.aggregate&&<Input size="compact" aria-label="HAVING minimum" placeholder="HAVING ≥" value={f.having} onChange={e=>fieldPatch(key,{having:e.target.value})}/>}</>}
          {config==='Columns'&&<Input size="compact" aria-label="Column alias" placeholder="Alias" value={f.alias} onChange={e=>fieldPatch(key,{alias:e.target.value})}/>}
          {config==='Sorting'&&<Select size="compact" label="Sort" value={f.sort} options={['','ASC','DESC'].map(value=>({value,label:value||'None'}))} onChange={value=>fieldPatch(key,{sort:value as FieldOption['sort']})}/>}
        </div>;}))}
        </div>
        <div className="hex-qb-filter" hidden={config!=='Options'}><Checkbox size="compact" aria-label="Distinct" checked={options.distinct} onChange={()=>setOptions(o=>({...o,distinct:!o.distinct}))}/><span>DISTINCT</span><Input size="compact" aria-label="Limit" placeholder="LIMIT" value={options.limit} onChange={e=>setOptions(o=>({...o,limit:e.target.value}))}/><Input size="compact" aria-label="Offset" placeholder="OFFSET" value={options.offset} onChange={e=>setOptions(o=>({...o,offset:e.target.value}))}/></div>
        </div>
      </section></div>
      <section className={'hex-qb-output'+(maximized?' maximized':'')} data-expanded={showOutput} hidden={!showOutput} style={maximized?undefined:{height:outputHeight}}>
        {!maximized&&<div className="hex-qb-output-splitter" role="separator" aria-label="Resize output panel" aria-orientation="horizontal" aria-valuemin={120} aria-valuemax={600} aria-valuenow={outputHeight} tabIndex={0} onKeyDown={e=>{if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();setOutputHeight(h=>Math.max(120,Math.min(600,h+(e.key==='ArrowUp'?16:-16))));}}} onPointerDown={e=>{if(e.button!==0)return;e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);}} onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))setOutputHeight(h=>Math.max(120,Math.min(600,h-e.movementY)));}}/>}
        <div className="hex-qb-tabs">
          {(['SQL Preview','Results'] as const).map(tab=><Button key={tab} size="compact" variant="ghost" aria-pressed={output===tab&&showOutput} onClick={()=>{setOutput(tab);setShowOutput(true);if(tab==='SQL Preview')setMaximized(false);}}>{tab}</Button>)}
          <span className="hex-qb-spacer"/>
          <Button size="compact" variant="ghost" disabled={!ready||busy} onClick={()=>void copySql()}><Copy/> Copy SQL</Button>
          <Button size="compact" variant="ghost" disabled={!ready||busy} onClick={()=>onOpenQuery(source,schema,sql)}><ExternalLink/> Open in Editor</Button>
          <Button size="compact" variant="ghost" aria-label="Hide output" title="Hide output" onClick={()=>{setShowOutput(false);setMaximized(false);}}><X/></Button>
        </div>
        <div className="hex-qb-preview" hidden={!showOutput||output!=='SQL Preview'}>
          {showOutput&&output==='SQL Preview'&&<Editor language="sql" theme={SQL_THEME} value={sql} height="100%" options={{readOnly:true,automaticLayout:true,minimap:{enabled:false},fontSize:12,scrollBeyondLastLine:false,wordWrap:'on',ariaLabel:'Generated SQL'}}/>}
        </div>
        {!result&&showOutput&&output==='Results'&&<p className="hex-qb-hint">Execute the query to view results.</p>}
      {result&&<section className={'hex-qb-results'+(maximized?' maximized':'')} hidden={!showOutput||output!=='Results'}>
        {!matching&&result.status==='success'&&<p role="status">Results belong to the previous SQL or connection. Run again to refresh.</p>}
        <QueryResultPanel state={matching?result:{...result,input:undefined}} maximized={maximized} onToggleMaximize={()=>setMaximized(v=>!v)} pageDisabled={!matching||busy||!ready} onPage={(page,limit,count)=>{if(matching&&result.input&&result.result?.page)void execute({...result.input,page,limit,count});}}/>
      </section>}
      </section>
      {(notice||checking)&&<div className="hex-qb-notice" role="status">{checking?'Checking / executing SQL…':notice}</div>}
      <footer>{schema&&available?`Database: ${schema}`:'No database selected'} · {nodes.length} tables · Read-only design workspace</footer>
    </section>;
}
