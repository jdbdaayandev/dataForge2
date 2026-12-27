import { useEffect, useState } from 'react';
import { ReactFlow, Background, Controls, Handle, Position, type Connection, useNodesState, type Node, type NodeProps } from '@xyflow/react';
import { invoke } from '@tauri-apps/api/core';
import { Database, Workflow, KeyRound, X } from 'lucide-react';
import { Button, Dialog, Select, Input, Checkbox } from '../../components/ui';
import '@xyflow/react/dist/style.css';
import './query-builder.css';
import {readTables,selectSql,foreignJoins,type Join,type JoinType,type Table,type Metadata} from './query-design';
import {operators,whereSql,type Filter,type Operator} from './query-filters';
import {aggregates,defaultField,emptyOptions,fieldKey,optionSql,type FieldOption} from './query-options';
type TableNode=Node<{table:Table; selected:string[]; toggle:(column:string)=>void; remove:()=>void},'queryTable'>;
function TableCard({data}:NodeProps<TableNode>){return <div className="hex-qb-table"><header><Database size={13}/><strong>{data.table.name}</strong><button type="button" className="nodrag" aria-label={'Remove '+data.table.name} onClick={data.remove}><X size={13}/></button></header><div className="hex-qb-columns nodrag nowheel">{data.table.columns.map(c=><div key={c.name} className="hex-qb-column"><Handle type="target" position={Position.Left} id={c.name}/><Handle type="source" position={Position.Right} id={c.name}/><Checkbox size="compact" aria-label={'Select '+c.name} checked={data.selected.includes(c.name)} onChange={()=>data.toggle(c.name)}/>{c.primary&&<KeyRound size={12}/>}<span title={c.name}>{c.name}</span><small title={c.type}>{c.type}</small></div>)}</div></div>}
const nodeTypes={queryTable:TableCard};

type Props = { onClose: () => void; connectionNames?: Record<string,string> };
export default function QueryBuilderWorkspace({onClose,connectionNames={}}:Props) {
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
  const add=(table:Table)=>{if(nodes.some(n=>n.id===table.name)||nodes.length>=20)return;
    setNodes(old=>[...old,{id:table.name,type:'queryTable',position:{x:40+(old.length%3)*280,y:40+Math.floor(old.length/3)*260},data:{table,selected:[],toggle:()=>{},remove:()=>{}}}]);};
  const displayed=nodes.map(n=>({...n,data:{...n.data,selected:selected[n.id]??[],toggle:(column:string)=>setSelected(old=>{const current=old[n.id]??[];return {...old,[n.id]:current.includes(column)?current.filter(c=>c!==column):[...current,column]};}),remove:()=>{setNodes(old=>old.filter(x=>x.id!==n.id));setFilters(old=>old.filter(f=>f.table!==n.id));setJoins(old=>old.filter(j=>j.from!==n.id&&j.to!==n.id));setSelected(old=>{const next={...old};delete next[n.id];return next;});}}}));
  const addJoin=(j:Join)=>setJoins(old=>{
    if(j.from===j.to||!nodes.some(n=>n.id===j.from&&n.data.table.columns.some(c=>c.name===j.left))||!nodes.some(n=>n.id===j.to&&n.data.table.columns.some(c=>c.name===j.right)))return old;
    const reachable=new Set([j.from]);let changed=true;while(changed){changed=false;for(const e of old){if(reachable.has(e.from)!==reachable.has(e.to)){reachable.add(e.from);reachable.add(e.to);changed=true;}}}return reachable.has(j.to)?old:[...old,j];});
  const connect=(c:Connection)=>{if(c.sourceHandle&&c.targetHandle)addJoin({id:JSON.stringify([c.source,c.sourceHandle,c.target,c.targetHandle]),from:c.source,to:c.target,left:c.sourceHandle,right:c.targetHandle,type:'INNER'});};
  const activeTables=nodes.map(n=>n.data.table);
  const base=selectSql(schema,activeTables,selected,joins);
  let sql=base;
  try{if(!base.startsWith('--'))sql=optionSql(base,whereSql(activeTables,filters),activeTables,selected,options);}catch(e){sql='-- '+(e instanceof Error?e.message:'Invalid filters');}
  const fieldPatch=(key:string,change:Partial<FieldOption>)=>setOptions(old=>({...old,fields:{...old.fields,[key]:{...defaultField,...old.fields[key],...change}}}));
  const patch=(id:string,change:Partial<Filter>)=>setFilters(old=>old.map(f=>f.id===id?{...f,...change}:f));
  return <Dialog open title="Visual Query Builder" size="wide" onClose={onClose} footer={<Button onClick={onClose}>Close</Button>}>
    <section className="hex-query-builder">
      <header className="hex-qb-toolbar">
        <Select size="compact" label="Connection" value={available?source:''} options={[{value:'',label:'Select connection'},...Object.entries(connectionNames).map(([value,label])=>({value,label}))]} onChange={value=>{setSchema('');setSchemas([]);setSource(value);}}/>
        <Select size="compact" label="Database" value={schema} disabled={!available||loading} options={[{value:'',label:'Select database'},...schemas.map(value=>({value,label:value}))]} onChange={setSchema}/>
        <Button size="compact" disabled={!available||loading} onClick={()=>setRevision(v=>v+1)}>Refresh databases</Button>
        {loading&&<span role="status">Reading databases…</span>}
      </header>
      {error&&<p role="alert" className="hex-qb-error">{error}</p>}
      <div className="hex-qb-main">
        <aside className="hex-qb-sidebar"><h3><Database size={14}/> Tables</h3><Input size="compact" aria-label="Search tables" placeholder="Search tables…" value={search} onChange={e=>setSearch(e.target.value)}/>{reading?<p>Reading tables…</p>:!schema?<p>Select a connection and database.</p>:<div className="hex-qb-table-list">{tables.filter(t=>t.name.toLowerCase().includes(search.toLowerCase())).map(t=><Button key={t.name} size="compact" disabled={nodes.some(n=>n.id===t.name)||nodes.length>=20} onClick={()=>add(t)}>{t.name}</Button>)}</div>}</aside>
        <div className="hex-qb-canvas"><ReactFlow nodes={displayed} nodeTypes={nodeTypes} onNodesChange={onNodesChange} onConnect={connect} edges={joins.map(j=>({id:j.id,source:j.from,target:j.to,sourceHandle:j.left,targetHandle:j.right,label:j.type,style:{stroke:'var(--app-primary)'}}))} deleteKeyCode={null} minZoom={0.15} maxZoom={2} proOptions={{hideAttribution:false}}><Background gap={20}/><Controls showInteractive={false}/></ReactFlow>{!nodes.length&&<div className="hex-qb-empty"><Workflow size={28}/><strong>Query design canvas</strong><span>Select a table from the sidebar.</span></div>}</div>
      </div>
      <div className="hex-qb-joins"><h3>JOIN relationships</h3><span>Drag from a right column handle to a left handle. Add tables before selecting a foreign key.</span>{foreign.filter(j=>nodes.some(n=>n.id===j.from)&&nodes.some(n=>n.id===j.to)).map(j=><Button key={j.id} size="compact" onClick={()=>addJoin(j)}>Add FK: {j.from}.{j.left} → {j.to}.{j.right}</Button>)}{joins.map(j=><div className="hex-qb-join" key={j.id}><span>{j.from}.{j.left} = {j.to}.{j.right}</span><Select size="compact" label="JOIN type" value={j.type} options={['INNER','LEFT','RIGHT'].map(value=>({value,label:value+' JOIN'}))} onChange={value=>setJoins(old=>old.map(e=>e.id===j.id?{...e,type:value as JoinType}:e))}/><Button size="compact" onClick={()=>setJoins(old=>old.filter(e=>e.id!==j.id))}>Remove</Button></div>)}</div>
      <details className="hex-qb-filters"><summary>WHERE conditions ({filters.length})</summary>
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
      </details>
      <details className="hex-qb-filters"><summary>Aggregations and query options</summary>
        {activeTables.flatMap(t=>t.columns.filter(c=>(selected[t.name]??[]).includes(c.name)).map(c=>{const key=fieldKey(t.name,c.name);const f=options.fields[key]??defaultField;return <div className="hex-qb-filter" key={key}>
          <span>{t.name}.{c.name}</span>
          <Select size="compact" label="Aggregate" value={f.aggregate} options={aggregates.map(value=>({value,label:value||'None'}))} onChange={value=>fieldPatch(key,{aggregate:value as FieldOption['aggregate'],group:false,having:''})}/>
          <Checkbox size="compact" aria-label="Group by" checked={f.group} disabled={!!f.aggregate} onChange={()=>fieldPatch(key,{group:!f.group})}/><span>Group by</span>
          <Input size="compact" aria-label="Column alias" placeholder="Alias" value={f.alias} onChange={e=>fieldPatch(key,{alias:e.target.value})}/>
          <Select size="compact" label="Sort" value={f.sort} options={['','ASC','DESC'].map(value=>({value,label:value||'None'}))} onChange={value=>fieldPatch(key,{sort:value as FieldOption['sort']})}/>
          {f.aggregate&&<Input size="compact" aria-label="HAVING minimum" placeholder="HAVING ≥" value={f.having} onChange={e=>fieldPatch(key,{having:e.target.value})}/>}
        </div>;}))}
        <div className="hex-qb-filter"><Checkbox size="compact" aria-label="Distinct" checked={options.distinct} onChange={()=>setOptions(o=>({...o,distinct:!o.distinct}))}/><span>DISTINCT</span><Input size="compact" aria-label="Limit" placeholder="LIMIT" value={options.limit} onChange={e=>setOptions(o=>({...o,limit:e.target.value}))}/><Input size="compact" aria-label="Offset" placeholder="OFFSET" value={options.offset} onChange={e=>setOptions(o=>({...o,offset:e.target.value}))}/></div>
      </details>
      <div className="hex-qb-preview"><h3>SQL preview</h3><pre>{sql}</pre></div>
      <footer>{schema&&available?`Database: ${schema}`:'No database selected'} · {nodes.length} tables · Read-only design workspace</footer>
    </section>
  </Dialog>;
}
