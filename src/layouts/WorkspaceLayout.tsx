import { useState } from 'react';
import { Home, Plus, FileCode, X } from 'lucide-react';
import BrandLogo from '../components/BrandLogo';
import './workspace-tabs.css';
import { Button } from '../components/ui';
import { useCommands } from '../commands/CommandContext';
import Explorer from '../features/explorer/Explorer';
import type { Connection } from '../features/explorer/connectionStore';
export default function WorkspaceLayout({tabs,active,onActivate,onCloseTab,onNewTab,onSql,sidebarVisible,items,onNew,onEdit,onRemove}: {tabs:{id:string;title:string;sql:string}[];active:string;onActivate:(id:string)=>void;onCloseTab:(id:string)=>void;onNewTab:()=>void;onSql:(id:string,sql:string)=>void;sidebarVisible:boolean;items:Connection[];onNew:()=>void;onEdit:(item:Connection)=>void;onRemove:(item:Connection)=>void}) {
 const [width,setWidth]=useState(260);
 const {enabled,execute}=useCommands();
 const resize=(value:number)=>setWidth(Math.max(180,Math.min(500,value)));
 return <div className="workspace-layout">
 {sidebarVisible && <><aside className="sidebar-slot" style={{width}}><Explorer items={items} onNew={onNew} onEdit={onEdit} onRemove={onRemove}/></aside><div className="resize-handle" role="separator" aria-label="Resize connections sidebar" aria-orientation="vertical" tabIndex={0} onKeyDown={e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();resize(width+(e.key==='ArrowLeft'?-10:10));}}} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);}} onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))resize(e.clientX-e.currentTarget.parentElement!.getBoundingClientRect().left);}}/></>}
 <main className="workspace-main"><div className="tabs df-tabs"><button className="df-tab" aria-selected={active==='home'} onClick={()=>onActivate('home')}><Home size={15}/>Home</button>{tabs.map(t=><div key={t.id} className="df-tab-group" data-active={active===t.id}><button className="df-tab" aria-selected={active===t.id} onClick={()=>onActivate(t.id)}><FileCode size={15}/>{t.title}{t.sql.trim()?' •':''}</button><button className="df-tab-close" aria-label={`Close ${t.title}`} onClick={()=>onCloseTab(t.id)}><X size={13}/></button></div>)}<button className="df-tab-close" aria-label="New query" onClick={onNewTab}><Plus size={16}/></button></div>{active==='home'?<div className="home-page"><div className="home-content"><div className="home-icon"><BrandLogo size={64}/></div><h1>Welcome to DataForge</h1><p>Database Management Studio</p><div className="home-actions"><Button variant="primary" disabled={!enabled('connection.new')} onClick={()=>void execute('connection.new')}><Plus/>New Connection</Button><Button variant="outline" disabled={!enabled('query.new')} onClick={()=>void execute('query.new')}><FileCode/>New Query</Button></div><p className="home-note">Connect to a database to start exploring and managing your data.</p><span className="home-version">DataForge · v2.0.0</span></div></div>:tabs.filter(t=>t.id===active).map(t=><section className="df-query" key={t.id}><div className="df-query-header">SQL draft · Execution available in a later phase</div><textarea aria-label="SQL draft" spellCheck={false} value={t.sql} onChange={e=>onSql(t.id,e.target.value)} placeholder="-- Write SQL here"/></section>)}</main>
 </div>;
}
