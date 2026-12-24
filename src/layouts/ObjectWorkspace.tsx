import { Button } from "../components/ui";
import type { ObjectTab } from '../features/workspace/useWorkspace';
import type { Connection } from '../features/explorer/connectionStore';
import { Database, Table2, Eye, Code2, FunctionSquare, Zap, CalendarClock } from 'lucide-react';
export default function ObjectWorkspace({tab,connection,connected,onReconnect,reconnecting}:{tab:ObjectTab;connection?:Connection;connected:boolean;onReconnect:()=>void;reconnecting:boolean}) {
  const Icon={Tables:Table2,Views:Eye,Procedures:Code2,Functions:FunctionSquare,Triggers:Zap,Events:CalendarClock}[tab.objectKind];
  return <section className="df-query" aria-label={tab.name}>
    <div className="df-query-header"><Database size={14}/>{connection?.name ?? 'Removed connection'} / {tab.database} / {tab.objectKind} · {connected?'Connected':'Disconnected'}</div>
    <div style={{padding:24,overflow:'auto'}}>{!connected && <div role="status" style={{marginBottom:16}}>Connection unavailable. Object tab retained. {connection && <Button disabled={reconnecting} onClick={onReconnect}>{reconnecting?"Please wait…":"Reconnect"}</Button>}</div>}<Icon size={28}/><h2 style={{fontSize:18,margin:'12px 0'}}>{tab.name}</h2><p>Object workspace · {tab.objectKind}</p><p style={{marginTop:12,color:'var(--app-muted)'}}>Data, structure and definition tools will be added in later phases. No SQL is executed by opening this tab.</p></div>
  </section>;
}
