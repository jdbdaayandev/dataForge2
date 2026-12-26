import { useLayoutDimension } from "../hooks/useLayoutDimension";
import { confirmAction } from '../components/ui/action-dialog';
import { useQueryRuns } from "../features/query/useQueryRuns";
import ObjectWorkspace from "./ObjectWorkspace";
import QueryDatabaseSelector from "./QueryDatabaseSelector";
import type { WorkspaceTab, ObjectIdentity } from "../features/workspace/useWorkspace";
import type { Session } from "../features/explorer/useConnectionSessions";
import type { Preferences } from '../features/settings/preferences';
import { lazy, Suspense, useState, useEffect } from 'react';
import AdministrationWorkspace from '../features/administration/AdministrationWorkspace';
import { Plus, FileCode } from 'lucide-react';
import BrandLogo from '../components/BrandLogo';
import './workspace-tabs.css';
import WorkspaceTabBar from './WorkspaceTabBar';
import { Button, Select } from '../components/ui';
import { useCommands } from '../commands/CommandContext';
import Explorer from '../features/explorer/Explorer';
import type { Connection } from '../features/explorer/connectionStore';
const QueryExecutionWorkspace = lazy(() => import("../features/query/QueryExecutionWorkspace"));
export default function WorkspaceLayout({preferences,selectedConnectionId,onSelectConnection,tabs,active,onActivate,onCloseTab,onCloseMany,onNewTab,onSql,onDatabase,onQueryConnection,onOpenObject,onNewContextQuery,onCloseDatabase,onReorder,sidebarVisible,items,onNew,onEdit,onRemove,sessions,onConnect,onDisconnect}: {preferences:Preferences;selectedConnectionId:string;onSelectConnection:(id:string)=>void;tabs:WorkspaceTab[];active:string;onActivate:(id:string)=>void;onCloseTab:(id:string)=>void;onCloseMany:(keep:string|null)=>void;onNewTab:()=>void;onSql:(id:string,sql:string)=>void;onDatabase:(id:string,database:string|null)=>void;onQueryConnection:(id:string,connectionId:string|null)=>void;onOpenObject:(object:ObjectIdentity)=>void;onCloseDatabase:(connectionId:string,database:string)=>void;onNewContextQuery:(connectionId:string,database:string|null,sql?:string)=>void;onReorder:(source:string,target:string,after:boolean)=>void;sidebarVisible:boolean;items:Connection[];onNew:()=>void;onEdit:(item:Connection)=>void;onRemove:(item:Connection)=>void;sessions:Record<string,Session>;onConnect:(item:Connection)=>void;onDisconnect:(item:Connection)=>void}) {
 const [width,setWidth]=useLayoutDimension("sidebar-width", 260, 180, 500);
 const runs=useQueryRuns(tabs);
 const [adminId,setAdminId]=useState<string|null>(null);
 const adminConnection=items.find(i=>i.id===adminId && sessions[i.id]?.state==='connected');
 useEffect(()=>{if(adminId&&!adminConnection)setAdminId(null);},[adminId,adminConnection]);
 const selectedAdmin=items.find(i=>i.id===selectedConnectionId && sessions[i.id]?.state==='connected');
 const {enabled,execute}=useCommands();
 const resize=(value:number)=>setWidth(Math.max(180,Math.min(500,value)));
 return <div className="workspace-layout">
 {sidebarVisible && <><aside className="sidebar-slot" style={{width}}><Explorer selected={selectedConnectionId} onSelect={onSelectConnection} items={items} onNew={onNew} onEdit={onEdit} onRemove={onRemove} sessions={sessions} onConnect={onConnect} onDisconnect={onDisconnect} onOpenObject={onOpenObject} onCloseDatabase={onCloseDatabase} onNewContextQuery={onNewContextQuery}/></aside><div className="resize-handle" role="separator" aria-label="Resize connections sidebar" aria-orientation="vertical" aria-valuemin={180} aria-valuemax={500} aria-valuenow={width} onDoubleClick={()=>resize(260)} tabIndex={0} onKeyDown={e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();resize(width+(e.key==='ArrowLeft'?-10:10));}}} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);}} onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))resize(e.clientX-e.currentTarget.parentElement!.getBoundingClientRect().left);}}/></>}
 {adminConnection && <AdministrationWorkspace key={adminConnection.id} connection={adminConnection} onClose={()=>setAdminId(null)}/>}
 <main className="workspace-main"><WorkspaceTabBar tabs={tabs} active={active} items={items} onActivate={onActivate} onClose={onCloseTab} onCloseMany={onCloseMany} onNew={onNewTab} onReorder={onReorder}/>{active==='home'?<div className="home-page"><div className="home-content"><div className="home-icon"><BrandLogo size={64}/></div><h1>Welcome to Hexora</h1><p>Database Management Studio</p><div className="home-actions"><Button variant="primary" disabled={!enabled('connection.new')} onClick={()=>void execute('connection.new')}><Plus/>New Connection</Button><Button variant="outline" disabled={!enabled('query.new')} onClick={()=>void execute('query.new')}><FileCode/>New Query</Button><Button variant="outline" disabled={!selectedAdmin} onClick={()=>{if(selectedAdmin)setAdminId(selectedAdmin.id);}}>Database Administration</Button></div><p className="home-note">Connect to a database to start exploring and managing your data.</p><span className="home-version">Hexora · v2.0.0</span></div></div>:tabs.filter(t=>t.id===active).map(t=>t.kind === "object" ? <ObjectWorkspace key={t.id} tab={t} connection={items.find(i=>i.id===t.connectionId)} connected={sessions[t.connectionId]?.state==="connected"} sessionState={sessions[t.connectionId]?.state} onConnect={onConnect}/> : <section className="df-query" key={t.id}><Suspense fallback={<div role="status" style={{padding:16}}>Loading query editor…</div>}><QueryExecutionWorkspace tab={t} connected={!!t.connectionId && sessions[t.connectionId]?.state==='connected'} preferences={preferences} onChange={value=>onSql(t.id,value)} runs={runs} contextControls={locked=><>
 <div className="hex-query-connection"><span>Connection</span><Select size="compact" label="Query connection" value={t.connectionId??''} options={[{value:'',label:'No connection'},...items.map(item=>({value:item.id,label:item.name}))]} disabled={locked} onChange={async value=>{if(value===(t.connectionId??''))return;if(t.sql.trim()&&!await confirmAction('Change the connection for this SQL draft? Verify the target before running.'))return;runs.clear(t.id);onQueryConnection(t.id,value||null);}}/></div>
 {t.connectionId && sessions[t.connectionId]?.state!=='connected' && items.some(i=>i.id===t.connectionId) && <Button size="compact" disabled={locked||['connecting','disconnecting'].includes(sessions[t.connectionId]?.state??'')} onClick={()=>{const item=items.find(i=>i.id===t.connectionId);if(item)onConnect(item);}}>Connect</Button>}
 <QueryDatabaseSelector key={`${t.id}:${t.connectionId}`} connectionId={t.connectionId} connected={!!t.connectionId && sessions[t.connectionId]?.state==='connected'} value={t.database} locked={locked} onChange={value=>{runs.clear(t.id);onDatabase(t.id,value);}}/>
 </>}/></Suspense></section>)}</main>
 </div>;
}
