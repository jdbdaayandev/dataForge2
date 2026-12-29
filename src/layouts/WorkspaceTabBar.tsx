import {toolTitles,toolTabId,type ToolId} from "./tool-registry";
import { useEffect, useRef, useState } from "react";
import { Home, FileCode, X, Plus, XCircle, PanelTopClose, Table2, Eye, Code2, FunctionSquare, Zap, CalendarClock, Server, Network, Workflow } from "lucide-react";
import type { WorkspaceTab } from "../features/workspace/useWorkspace";
import type { Connection } from "../features/explorer/connectionStore";

type Props = {toolOpen:ToolId[];onToolActivate:(id:ToolId)=>void;onToolClose:(id:ToolId)=>void; builderOpen:boolean; onBuilderActivate:()=>void; onBuilderClose:()=>void; modelOpen:boolean; onModelActivate:()=>void; onModelClose:()=>void; adminConnection?:Connection; onAdminActivate?:()=>void; onAdminClose?:()=>void; tabs: WorkspaceTab[]; active: string; items: Connection[]; onActivate: (id: string) => void; onClose: (id: string) => void; onCloseMany: (keep: string | null) => void; onReorder: (source:string,target:string,after:boolean)=>void; onNew: () => void };
export default function WorkspaceTabBar({toolOpen,onToolActivate,onToolClose,builderOpen,onBuilderActivate,onBuilderClose,modelOpen,onModelActivate,onModelClose,adminConnection,onAdminActivate,onAdminClose,tabs, active, items, onActivate, onClose, onCloseMany, onNew, onReorder}: Props) {
  const [menu, setMenu] = useState<{id:string;x:number;y:number}|null>(null);
  const gesture = useRef<{id:string;pointer:number;x:number;y:number;moved:boolean}|null>(null);
  const suppressClick = useRef(false);
  const [dragging,setDragging] = useState<string|null>(null);
  const [drop,setDrop] = useState<{id:string;after:boolean}|null>(null);
  const clearDrag = () => {gesture.current=null;setDragging(null);setDrop(null);};
  const findDrop = (x:number,y:number,source:string) => {
    const bounds=strip.current?.getBoundingClientRect();
    if(!bounds||y<bounds.top-12||y>bounds.bottom+12)return null;
    const nodes=Array.from(strip.current!.querySelectorAll<HTMLElement>('[data-tab-id]'));
    const target=nodes.find(n=>x<n.getBoundingClientRect().right)??nodes[nodes.length-1];
    if(!target||target.dataset.tabId===source)return null;
    const r=target.getBoundingClientRect();return {id:target.dataset.tabId!,after:x>r.left+r.width/2};
  };
  useEffect(()=>{const cancel=(e:KeyboardEvent)=>{if(e.key==='Escape'&&gesture.current){suppressClick.current=true;clearDrag();}};window.addEventListener('keydown',cancel);return()=>window.removeEventListener('keydown',cancel);},[]);
  const menuRef = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = strip.current;
    if (!node) return;
    const wheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey || node.scrollWidth <= node.clientWidth) return;
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      if (!delta) return;
      event.preventDefault();
      node.scrollLeft += delta * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? node.clientWidth : 1);
    };
    node.addEventListener('wheel', wheel, {passive:false});
    return () => node.removeEventListener('wheel', wheel);
  }, []);
  const hasTabs = !!(tabs.length || toolOpen.length || builderOpen || modelOpen || adminConnection);
  const trigger = useRef<HTMLElement|null>(null);
  useEffect(() => {
    strip.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({block:'nearest',inline:'nearest'});
  }, [active, tabs.length, adminConnection, modelOpen, builderOpen, toolOpen]);
  useEffect(() => {
    if (!menu) return;
    menuRef.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
    const dismiss = (e: PointerEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(null); };
    const resize = () => setMenu(null);
    window.addEventListener('pointerdown',dismiss); window.addEventListener('resize',resize);
    return () => {window.removeEventListener('pointerdown',dismiss);window.removeEventListener('resize',resize);};
  }, [menu]);
  const show = (id:string,x:number,y:number,element:HTMLElement) => {
    trigger.current=element;
    setMenu({id,x:Math.max(4,Math.min(x,window.innerWidth-220)),y:Math.max(4,Math.min(y,window.innerHeight-145))});
  };
  const action = (fn:()=>void) => {setMenu(null);fn();};
  return <div className="df-tabbar-shell">
    <div className="tabs df-tabs" ref={strip} role="tablist" aria-label="Workspace tabs">
      <button type="button" role="tab" className="df-tab" aria-selected={active==='home'} onClick={()=>onActivate('home')}><Home size={14}/>Home</button>
      {tabs.map(t => <div className="df-tab-group" key={t.id} data-active={active===t.id} data-dragging={dragging===t.id} data-drop={drop?.id===t.id?(drop.after?'after':'before'):undefined}
        data-tab-id={t.id}
        onContextMenu={e=>{e.preventDefault();show(t.id,e.clientX,e.clientY,e.currentTarget.querySelector('button')!);}}>
        <button type="button" role="tab" className="df-tab" onPointerDown={e=>{if(e.button!==0)return;suppressClick.current=false;gesture.current={id:t.id,pointer:e.pointerId,x:e.clientX,y:e.clientY,moved:false};e.currentTarget.setPointerCapture(e.pointerId);}} onPointerMove={e=>{const g=gesture.current;if(!g||g.pointer!==e.pointerId)return;if(!g.moved&&Math.hypot(e.clientX-g.x,e.clientY-g.y)<5)return;g.moved=true;suppressClick.current=true;setDragging(g.id);setMenu(null);setDrop(findDrop(e.clientX,e.clientY,g.id));}} onPointerUp={e=>{const g=gesture.current;if(!g||g.pointer!==e.pointerId)return;const target=g.moved?findDrop(e.clientX,e.clientY,g.id):null;if(target)onReorder(g.id,target.id,target.after);clearDrag();}} onPointerCancel={clearDrag} onLostPointerCapture={clearDrag} aria-selected={active===t.id} title={`${t.title} — ${items.find(i=>i.id===t.connectionId)?.name ?? 'No available connection'}${t.database ? ' / '+t.database : ''}`} onClick={()=>{if(suppressClick.current){suppressClick.current=false;return;}onActivate(t.id);}} onKeyDown={e=>{if(e.altKey&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){e.preventDefault();const after=e.key==='ArrowRight';const target=tabs[tabs.findIndex(x=>x.id===t.id)+(after?1:-1)];if(target)onReorder(t.id,target.id,after);return;}if(e.key==='ContextMenu'||(e.shiftKey&&e.key==='F10')){e.preventDefault();const r=e.currentTarget.getBoundingClientRect();show(t.id,r.left,r.bottom,e.currentTarget);}}}>{t.kind === "query" ? <FileCode size={14}/> : (()=>{const Icon={Tables:Table2,Views:Eye,Procedures:Code2,Functions:FunctionSquare,Triggers:Zap,Events:CalendarClock}[t.objectKind];return <Icon size={14}/>;})()}<span className="df-tab-title">{t.title}</span></button>
        <button type="button" className="df-tab-close" data-dirty={t.kind === "query" && !!t.sql.trim()} title={t.kind === "query" && t.sql.trim() ? `Close ${t.title} (unsaved SQL)` : `Close ${t.title}`} aria-label={t.kind === "query" && t.sql.trim() ? `Close ${t.title} (unsaved SQL)` : `Close ${t.title}`} onClick={()=>onClose(t.id)}><X size={12} className="df-tab-close-icon"/>{t.kind === "query" && !!t.sql.trim() && <span className="df-tab-dirty" aria-hidden="true"/>}</button>
      </div>)}
      {toolOpen.map(id=><div key={id} className="df-tab-group" data-active={active===toolTabId(id)}><button type="button" role="tab" className="df-tab" aria-selected={active===toolTabId(id)} onClick={()=>onToolActivate(id)}><Eye size={14}/><span className="df-tab-title">{toolTitles[id]}</span></button><button type="button" className="df-tab-close" aria-label={`Close ${toolTitles[id]}`} onClick={()=>onToolClose(id)}><X size={12}/></button></div>)}
      {builderOpen && <div className="df-tab-group" data-active={active==='__builder__'}><button type="button" role="tab" className="df-tab" aria-selected={active==='__builder__'} onClick={onBuilderActivate}><Workflow size={14}/><span className="df-tab-title">Visual Query Builder</span></button><button type="button" className="df-tab-close" title="Hide builder (draft retained)" aria-label="Hide visual query builder" onClick={onBuilderClose}><X size={12}/></button></div>}
      {modelOpen && <div className="df-tab-group" data-active={active==='__model__'}><button type="button" role="tab" className="df-tab" aria-selected={active==='__model__'} onClick={onModelActivate}><Network size={14}/><span className="df-tab-title">Database Model</span></button><button type="button" className="df-tab-close" title="Hide model (draft retained)" aria-label="Hide database model" onClick={onModelClose}><X size={12}/></button></div>}
      {adminConnection && <div className="df-tab-group" data-active={active==='__administration__'}><button type="button" role="tab" className="df-tab" aria-selected={active==='__administration__'} onClick={onAdminActivate}><Server size={14}/><span className="df-tab-title">Administration · {adminConnection.name}</span></button><button type="button" className="df-tab-close" aria-label="Close administration" onClick={onAdminClose}><X size={12}/></button></div>}
    </div>
    <button type="button" className="df-tab-close df-tab-new" title="New query" aria-label="New query" onClick={onNew}><Plus size={16}/></button>
    <button type="button" className="df-tab-close df-tab-new" title="Close all tabs (Ctrl+Shift+W)" aria-label="Close all tabs" disabled={!hasTabs} onClick={()=>onCloseMany(null)}><XCircle size={16}/></button>
    {menu && <div className="df-tab-menu" ref={menuRef} role="menu" style={{left:menu.x,top:menu.y}} onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();setMenu(null);trigger.current?.focus();}else if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){e.preventDefault();const buttons=Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));const i=buttons.indexOf(document.activeElement as HTMLButtonElement);buttons[e.key==='Home'?0:e.key==='End'?buttons.length-1:(i+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length]?.focus();}}}>
      <button role="menuitem" onClick={()=>action(()=>onClose(menu.id))}><X size={14}/>Close Tab</button>
      <button role="menuitem" disabled={tabs.length<2} onClick={()=>action(()=>onCloseMany(menu.id))}><PanelTopClose size={14}/>Close Other Tabs</button>
      <button role="menuitem" onClick={()=>action(()=>onCloseMany(null))}><XCircle size={14}/>Close All Tabs</button>
      <hr/><button role="menuitem" onClick={()=>action(onNew)}><Plus size={14}/>New Query</button>
    </div>}
  </div>;
}
