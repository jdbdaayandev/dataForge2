import ManagedObjectWorkspace from "../features/objects/ManagedObjectWorkspace";
import ProcedureWorkspace from "../features/objects/ProcedureWorkspace";
import TableWorkspaceTabs from "../features/table-data/TableWorkspaceTabs";
import { hasTableDraft } from "../features/table-data/table-drafts";
import type { ObjectTab } from '../features/workspace/useWorkspace';
import type { Connection } from '../features/explorer/connectionStore';
import { Table2, Eye, Code2, FunctionSquare, Zap, CalendarClock } from 'lucide-react';
export default function ObjectWorkspace({tab,connected}:{tab:ObjectTab;connection?:Connection;connected:boolean}) {
  const Icon={Tables:Table2,Views:Eye,Procedures:Code2,Functions:FunctionSquare,Triggers:Zap,Events:CalendarClock}[tab.objectKind];
  return <section className="df-query" aria-label={tab.name}>
    {tab.objectKind === "Tables" && (connected || hasTableDraft(tab.id)) ? <TableWorkspaceTabs key={tab.id} tab={tab} connected={connected}/> : tab.objectKind === "Procedures" ? <ProcedureWorkspace key={tab.id} tab={tab} connected={connected}/> : tab.objectKind === "Functions" || tab.objectKind === "Triggers" || tab.objectKind === "Events" || tab.objectKind === "Views" ? <ManagedObjectWorkspace key={tab.id} tab={tab} connected={connected} kind={tab.objectKind === "Functions" ? "function" : tab.objectKind === "Triggers" ? "trigger" : tab.objectKind === "Events" ? "event" : "view"}/> : <div style={{padding:24,overflow:'auto'}}>{!connected && <div role="status" style={{marginBottom:16}}>Connection unavailable. Open the connection from the explorer.</div>}<Icon size={28}/><h2 style={{fontSize:18,margin:'12px 0'}}>{tab.name}</h2><p>Object workspace · {tab.objectKind}</p><p style={{marginTop:12,color:'var(--app-muted)'}}>Data, structure and definition tools will be added in later phases. No SQL is executed by opening this tab.</p></div>}
  </section>;
}
