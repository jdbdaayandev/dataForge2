import { useEffect, useState } from 'react';
import { database, type SchemaMetadata } from '../services/database';

type Props = { connectionId:string|null; connected:boolean; value:string|null; onChange:(value:string|null)=>void };
export default function QueryDatabaseSelector({connectionId,connected,value,onChange}:Props) {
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
  return <span className="df-query-database"><label>Database <select aria-label="Query database" value={value??''} disabled={!connected||loading||!!error} onChange={e=>onChange(e.target.value||null)}><option value="">No default database</option>{value&&!schemas.some(s=>s.name===value)&&<option value={value}>{value} (unverified)</option>}{schemas.map(s=><option key={s.name} value={s.name}>{s.name}</option>)}</select></label><button type="button" disabled={!connected||loading} onClick={()=>setRevision(n=>n+1)}>{loading?'Loading…':error?'Retry':'Refresh'}</button>{error&&<span role="alert">{error}</span>}</span>;
}
