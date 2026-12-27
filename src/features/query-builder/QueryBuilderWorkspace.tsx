import { useEffect, useState } from 'react';
import { ReactFlow, Background, Controls, useNodesState, type Node, type NodeProps } from '@xyflow/react';
import { invoke } from '@tauri-apps/api/core';
import { Database, Workflow, KeyRound, X } from 'lucide-react';
import { Button, Dialog, Select, Input, Checkbox } from '../../components/ui';
import '@xyflow/react/dist/style.css';
import './query-builder.css';
import {readTables,selectSql,type Table,type Metadata} from './query-design';
type TableNode=Node<{table:Table; selected:string[]; toggle:(column:string)=>void; remove:()=>void},'queryTable'>;
function TableCard({data}:NodeProps<TableNode>){return <div className="hex-qb-table"><header><Database size={13}/><strong>{data.table.name}</strong><button type="button" className="nodrag" aria-label={'Remove '+data.table.name} onClick={data.remove}><X size={13}/></button></header><div className="hex-qb-columns nodrag nowheel">{data.table.columns.map(c=><div key={c.name} className="hex-qb-column"><Checkbox size="compact" aria-label={'Select '+c.name} checked={data.selected.includes(c.name)} onChange={()=>data.toggle(c.name)}/>{c.primary&&<KeyRound size={12}/>}<span title={c.name}>{c.name}</span><small title={c.type}>{c.type}</small></div>)}</div></div>}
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
    setTables([]);setNodes([]);setSelected({});setSearch('');setReading(false);
    if(source&&schema&&available){setReading(true);setError('');
      void invoke<Metadata>('database_model_reverse',{connectionId:source,schema})
        .then(meta=>{if(active)setTables(readTables(meta));})
        .catch(()=>{if(active)setError('Unable to read table metadata.');})
        .finally(()=>{if(active)setReading(false);});}
    return()=>{active=false;};
  },[source,schema,available,revision,setNodes]);
  const add=(table:Table)=>{if(nodes.some(n=>n.id===table.name)||nodes.length>=20)return;
    setNodes(old=>[...old,{id:table.name,type:'queryTable',position:{x:40+(old.length%3)*280,y:40+Math.floor(old.length/3)*260},data:{table,selected:[],toggle:()=>{},remove:()=>{}}}]);};
  const displayed=nodes.map(n=>({...n,data:{...n.data,selected:selected[n.id]??[],toggle:(column:string)=>setSelected(old=>{const current=old[n.id]??[];return {...old,[n.id]:current.includes(column)?current.filter(c=>c!==column):[...current,column]};}),remove:()=>{setNodes(old=>old.filter(x=>x.id!==n.id));setSelected(old=>{const next={...old};delete next[n.id];return next;});}}}));
  const sql=selectSql(schema,nodes.map(n=>n.data.table),selected);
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
        <div className="hex-qb-canvas"><ReactFlow nodes={displayed} nodeTypes={nodeTypes} onNodesChange={onNodesChange} nodesConnectable={false} edges={[]} deleteKeyCode={null} minZoom={0.15} maxZoom={2} proOptions={{hideAttribution:false}}><Background gap={20}/><Controls showInteractive={false}/></ReactFlow>{!nodes.length&&<div className="hex-qb-empty"><Workflow size={28}/><strong>Query design canvas</strong><span>Select a table from the sidebar.</span></div>}</div>
      </div>
      <div className="hex-qb-preview"><h3>SQL preview</h3><pre>{sql}</pre></div>
      <footer>{schema&&available?`Database: ${schema}`:'No database selected'} · {nodes.length} tables · Read-only design workspace</footer>
    </section>
  </Dialog>;
}
