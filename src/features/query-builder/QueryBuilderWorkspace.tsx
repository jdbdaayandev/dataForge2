import { useEffect, useState } from 'react';
import { ReactFlow, Background, Controls } from '@xyflow/react';
import { invoke } from '@tauri-apps/api/core';
import { Database, Workflow } from 'lucide-react';
import { Button, Dialog, Select } from '../../components/ui';
import '@xyflow/react/dist/style.css';
import './query-builder.css';

type Props = { onClose: () => void; connectionNames?: Record<string,string> };
export default function QueryBuilderWorkspace({onClose,connectionNames={}}:Props) {
  const [source,setSource]=useState('');
  const [schema,setSchema]=useState('');
  const [schemas,setSchemas]=useState<string[]>([]);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState('');
  const [revision,setRevision]=useState(0);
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
        <aside className="hex-qb-sidebar"><h3><Database size={14}/> Tables</h3><p>{schema?'Table selection will be enabled in the next phase.':'Select a connection and database.'}</p></aside>
        <div className="hex-qb-canvas"><ReactFlow nodes={[]} edges={[]} deleteKeyCode={null} minZoom={0.15} maxZoom={2} proOptions={{hideAttribution:false}}><Background gap={20}/><Controls showInteractive={false}/></ReactFlow><div className="hex-qb-empty"><Workflow size={28}/><strong>Query design canvas</strong><span>Table selection and joins are coming in subsequent phases.</span></div></div>
      </div>
      <div className="hex-qb-preview"><h3>SQL preview</h3><pre>-- No query designed</pre></div>
      <footer>{schema&&available?`Database: ${schema}`:'No database selected'} · 0 tables · Read-only design workspace</footer>
    </section>
  </Dialog>;
}
