import { subscribeMetadataChange } from '../features/explorer/metadata-events';
import { useEffect, useState } from 'react';
import { database, type SchemaMetadata } from '../services/database';

import { Select, Button } from '../components/ui';
import '../features/explorer/connection-dialog.css';
import './query-database.css';

type Props = { connectionId:string|null; connected:boolean; locked?:boolean; value:string|null; onChange:(value:string|null)=>void };
export default function QueryDatabaseSelector({connectionId,connected,locked,value,onChange}:Props) {
  const [schemas,setSchemas]=useState<SchemaMetadata[]>([]);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState('');
  const [revision,setRevision]=useState(0);
  useEffect(()=>subscribeMetadataChange(change=>{if(connected && change.connectionId===connectionId && change.scope==='databases')setRevision(n=>n+1);}),[connectionId,connected]);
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
    <span>Database</span>
    <Select size="compact" label="Query database" value={value??''} options={options} disabled={locked||!connected||loading||!!error} onChange={next=>onChange(next||null)}/>
    <Button size="compact" variant="outline" type="button" className="df-query-refresh" disabled={locked||!connected||loading} onClick={()=>setRevision(n=>n+1)}>{loading?'Loading…':error?'Retry':'Refresh'}</Button>
    {error&&<span role="alert">{error}</span>}
  </div>;
}
