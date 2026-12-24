import { useEffect, useState, useId } from 'react';
import { database, type SchemaMetadata } from '../services/database';

import { ConnectionSelect } from '../features/explorer/ConnectionControls';
import '../features/explorer/connection-dialog.css';
import './query-database.css';

type Props = { connectionId:string|null; connected:boolean; value:string|null; onChange:(value:string|null)=>void };
export default function QueryDatabaseSelector({connectionId,connected,value,onChange}:Props) {
  const id = useId();
  const [schemas,setSchemas]=useState<SchemaMetadata[]>([]);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState('');
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    let cancelled=false;
    setSchemas([]);setError('');setLoading(false);
    if(!connectionId||!connected)return;
    setLoading(true);
    database.mysqlSchemas(connectionId).then(result=>{if(!cancelled)setSchemas(result);}).catch(()=>{if(!cancelled)setError('Unable to load databases');}).finally(()=>{if(!cancelled)setLoading(false);});
    return()=>{cancelled=true;};
  },[connectionId,connected,revision]);
  const options = [
    {value:'',label:'No default database'},
    ...(value && !schemas.some(s=>s.name===value) ? [{value,label:`${value} (unverified)`}] : []),
    ...schemas.map(s=>({value:s.name,label:s.name})),
  ];
  return <div className="df-query-database">
    <label htmlFor={id}>Database</label>
    <ConnectionSelect<string> id={id} label="Query database" value={value??''} options={options} disabled={!connected||loading||!!error} onChange={next=>onChange(next||null)}/>
    <button type="button" className="df-query-refresh" disabled={!connected||loading} onClick={()=>setRevision(n=>n+1)}>{loading?'Loading…':error?'Retry':'Refresh'}</button>
    {error&&<span role="alert">{error}</span>}
  </div>;
}
