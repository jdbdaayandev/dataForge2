import {toolTabId,type ToolId} from "./tool-registry";
import {useToolbarHandlers} from '../features/explorer/toolbar-target';
import { useWorkspace } from "../features/workspace/useWorkspace";
import { useConnectionSessions } from "../features/explorer/useConnectionSessions";
import { Dialog, Input } from "../components/ui";
import { databaseCredentials } from "../services/database";
import Settings from "../features/settings/Settings";
import {loadPreferences,savePreferences} from "../features/settings/preferences";
import ConnectionDialog from "../features/explorer/ConnectionDialog";
import { loadConnections, saveConnections, type Connection } from "../features/explorer/connectionStore";
import { ConfirmDialog } from "../components/ui";
import AboutDataForge from "../components/AboutDataForge";
import { Button } from "../components/ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTheme, persistTheme, STORAGE_KEY } from "../hooks/useTheme";
import { CommandProvider } from "../commands/CommandContext";
import CommandPalette from "../commands/CommandPalette";
import { desktop, isDesktop } from "../services/desktop";
import type { CommandHandlers } from "../commands/registry";
import CommandError from "../commands/CommandError";
import TitleBar from "./TitleBar";
import MenuBar from "./MenuBar";
import Toolbar from "./Toolbar";
import WorkspaceLayout from "./WorkspaceLayout";
import StatusBar from "./StatusBar";

export default function MainLayout() {
  const session = useConnectionSessions();
  const [items,setItems] = useState(loadConnections);
  const [editor,setEditor] = useState<Connection | "new" | null>(null);
  const [remove,setRemove] = useState<Connection | null>(null);
  const [removing,setRemoving] = useState(false);
  const [storageError,setStorageError] = useState("");
  const persist = (next:Connection[]) => {saveConnections(next);setItems(next);};
  const [preferences,setPreferences] = useState(loadPreferences);
  const sidebarVisible = preferences.sidebar;
  const { theme, setTheme, setPreview } = useTheme();
  const [dialog, setDialog] = useState<"about" | "appearance" | "palette" | null>(null);
  const workspace = useWorkspace(items.map(item => item.id));
  useEffect(() => {
    const offline = Object.entries(session.sessions).filter(([,s]) => s.state === 'disconnected' || s.state === 'unavailable').map(([id]) => id);
    if (offline.length) workspace.closeOfflineTabs(offline);
  }, [session.sessions]);
  const { tabs, active, activate: setActive, closeTab, closeMany } = workspace;
  const [selectedConnectionId,setSelectedConnectionId] = useState("");
  const [toolOpen,setToolOpen]=useState<ToolId[]>([]);
  const [selectedTool,setSelectedTool]=useState<ToolId>("sensitive");
  const toolGuards=useRef(new Map<ToolId,()=>boolean>());
  const registerToolGuard=useCallback((id:ToolId,guard:()=>boolean)=>{toolGuards.current.set(id,guard);return ()=>{if(toolGuards.current.get(id)===guard)toolGuards.current.delete(id);};},[]);
  const [toolActive,setToolActive]=useState(false);
  const hideTool=(id:ToolId=selectedTool)=>{if(toolGuards.current.get(id)?.()===false)return;if(id===selectedTool)setToolActive(false);setToolOpen(prev=>prev.filter(x=>x!==id));};
  const [builderOpen,setBuilderOpen]=useState(false);
  const [builderActive,setBuilderActive]=useState(false);
  const openBuilder=()=>{setToolActive(false);setModelActive(false);setAdminActive(false);setBuilderOpen(true);setBuilderActive(true);};
  const hideBuilder=()=>{setBuilderActive(false);setBuilderOpen(false);};
  const [modelOpen,setModelOpen] = useState(false);
  const [modelActive,setModelActive] = useState(false);
  const openModel = () => {setToolActive(false);setBuilderActive(false);setAdminActive(false);setModelOpen(true);setModelActive(true);};
  const hideModel = () => {setModelActive(false);setModelOpen(false);};
  const [adminActive,setAdminActive] = useState(false);
  const [adminId,setAdminId] = useState<string|null>(null);
  const selectedAdmin = items.find(item=>item.id===selectedConnectionId && session.sessions[item.id]?.state==='connected');
  const adminConnection = items.find(item=>item.id===adminId && session.sessions[item.id]?.state==='connected');
  useEffect(()=>{if(adminId && !adminConnection){setAdminId(null);setAdminActive(false);}},[adminId,adminConnection]);
  const closingAll = useRef(false);
  const closeAllTabs = async () => {
    if (closingAll.current) return;
    closingAll.current = true;
    try {
      for (const id of toolOpen) {
        if (toolGuards.current.get(id)?.() === false) return;
      }
      if (!await closeMany(null)) return;
      setToolOpen([]); setToolActive(false);
      hideBuilder(); hideModel();
      setAdminId(null); setAdminActive(false);
      setActive('home');
    } finally { closingAll.current = false; }
  };
  const closeWorkspaceTabs = (keep: string | null) => keep === null ? closeAllTabs() : closeMany(keep);
  const newTab = () => { setToolActive(false);setBuilderActive(false);setModelActive(false); setAdminActive(false); const current = tabs.find(t => t.id === active); workspace.newQuery(current ? current.connectionId : selectedConnectionId || null, current?.database ?? null); };
  const activeQuery = tabs.find(t => t.id === active);
  const statusConnectionId = activeQuery ? activeQuery.connectionId : selectedConnectionId;
  const modal = useRef<HTMLDialogElement>(null);
  const toggleSidebar = () => { const next = {...preferences, sidebar: !preferences.sidebar}; savePreferences(next); setPreferences(next); };
  useEffect(() => {
    if (dialog && dialog !== "appearance" && !modal.current?.open) modal.current?.showModal();
    if ((!dialog || dialog === "appearance") && modal.current?.open) modal.current.close();
  }, [dialog]);
  const toolbarHandlers=useToolbarHandlers(id=>session.sessions[id]?.state==='connected',sidebarVisible);
  const openTool=(id:ToolId)=>{setBuilderActive(false);setModelActive(false);setAdminActive(false);setSelectedTool(id);setToolOpen(prev=>prev.includes(id)?prev:[...prev,id]);setToolActive(true);};
  const cycleTab=(direction:number)=>{
    const ids=['home',...tabs.map(t=>t.id),...(builderOpen?['__builder__']:[]),...(modelOpen?['__model__']:[]),...(adminConnection?['__administration__']:[]),...toolOpen.map(toolTabId)];
    const current=toolActive?toolTabId(selectedTool):builderActive?'__builder__':modelActive?'__model__':adminActive?'__administration__':active;
    const next=ids[(Math.max(0,ids.indexOf(current))+direction+ids.length)%ids.length];
    const target=toolOpen.find(id=>toolTabId(id)===next);
    if(target)openTool(target);
    else if(next==='__builder__')openBuilder();
    else if(next==='__model__')openModel();
    else {setToolActive(false);setBuilderActive(false);setModelActive(false);setAdminActive(next==='__administration__');if(next!=='__administration__')setActive(next);}
  };
  const handlers: CommandHandlers = {
    ...toolbarHandlers,
    'model.new': openModel,
    'query.builder': openBuilder,
    ...(selectedAdmin ? {'database.administration':()=>{setToolActive(false);setBuilderActive(false);setModelActive(false);setAdminId(selectedAdmin.id);setAdminActive(true);}} : {}),
    'query.new': newTab,
    ...(toolActive ? {'tab.close':()=>hideTool()} : builderActive ? {'tab.close':hideBuilder} : modelActive ? {'tab.close':hideModel} : adminActive && adminConnection ? {'tab.close':()=>{setAdminId(null);setAdminActive(false);}} : active!=="home" ? {'tab.close':()=>closeTab(active)} : {}),
    ...(tabs.length || toolOpen.length || builderOpen || modelOpen || adminConnection ? {'tab.closeAll':closeAllTabs} : {}),
    ...(tabs.length ? {'tab.closeOthers':()=>closeMany(active).then(()=>{})} : {}),
    ...(tabs.length||builderOpen||modelOpen||adminConnection||toolOpen.length?{'tab.next':()=>cycleTab(1),'tab.previous':()=>cycleTab(-1)}:{}),
    'tab.home':()=>{setToolActive(false);setBuilderActive(false);setModelActive(false);setAdminActive(false);setActive('home');},
    'connection.new': () => setEditor('new'),
    'view.sidebar': toggleSidebar,
    'view.appearance': () => setDialog('appearance'),
    'help.about': () => setDialog('about'),
    'command.palette': () => setDialog('palette'),
    ...(isDesktop ? {'window.minimize': desktop.minimize, 'window.maximize': desktop.toggleMaximize, 'window.exit': desktop.close} : {}),
  };
  return <CommandProvider handlers={handlers} modalOpen={dialog !== null || editor !== null || remove !== null || session.prompt !== null}><div className={`app-shell flex h-full flex-col overflow-hidden bg-background text-foreground ${preferences.density === "comfortable" ? "df-comfortable" : ""}`} style={{fontSize:preferences.fontSize}}>
    <TitleBar modalOpen={dialog !== null || editor !== null || remove !== null || session.prompt !== null}>
      <MenuBar onOpenTool={openTool} connectionNames={Object.fromEntries(items.map(item=>[item.id,item.name]))} theme={theme} setTheme={setTheme} sidebarVisible={sidebarVisible}/>
    </TitleBar>
    {preferences.toolbar && <Toolbar sidebarVisible={sidebarVisible}/>}
    <WorkspaceLayout toolOpen={toolOpen} selectedTool={selectedTool} registerToolGuard={registerToolGuard} toolActive={toolActive} onToolActivate={openTool} onToolClose={hideTool} builderOpen={builderOpen} builderActive={builderActive} onBuilderActivate={openBuilder} onBuilderClose={hideBuilder} modelOpen={modelOpen} modelActive={modelActive} onModelActivate={openModel} onModelClose={hideModel} preferences={preferences} selectedConnectionId={selectedConnectionId} onSelectConnection={setSelectedConnectionId} tabs={tabs} active={active} onActivate={id=>{setToolActive(false);setBuilderActive(false);setModelActive(false);setAdminActive(false);setActive(id);}} adminConnection={adminConnection} adminActive={adminActive && !!adminConnection} onAdminActivate={()=>{setToolActive(false);setBuilderActive(false);setModelActive(false);setAdminActive(true);}} onAdminClose={()=>{setAdminId(null);setAdminActive(false);}} onCloseTab={closeTab} onCloseMany={closeWorkspaceTabs} onNewTab={newTab} onOpenObject={object=>{setToolActive(false);setBuilderActive(false);setModelActive(false);setAdminActive(false);workspace.openObject(object);}} onCloseDatabase={workspace.closeDatabaseObjects} onNewContextQuery={(...args)=>{setToolActive(false);setBuilderActive(false);setModelActive(false);setAdminActive(false);workspace.newQuery(...args);}} onSql={workspace.updateSql} onDatabase={workspace.updateDatabase} onQueryConnection={workspace.updateConnection} onReorder={workspace.reorderTab} sidebarVisible={sidebarVisible} items={items} onNew={()=>setEditor("new")} sessions={session.sessions} onConnect={item=>void session.connect(item)} onDisconnect={item=>void session.disconnect(item.id).catch(e=>session.setError(String(e)))} onEdit={item=>{void session.disconnect(item.id).then(()=>setEditor(item)).catch(e=>session.setError(String(e)));}} onRemove={setRemove}/>
    {editor && <ConnectionDialog initial={editor === "new" ? undefined : editor} onClose={()=>setEditor(null)} onSave={item=>{persist(items.some(x=>x.id===item.id)?items.map(x=>x.id===item.id?item:x):[...items,item]);setEditor(null);}}/>}
    {remove && <ConfirmDialog open title="Remove connection" danger message={`Remove ${remove.name} from saved connections? No database data will be deleted. ${tabs.filter(t=>t.connectionId===remove.id).length} associated workspace tab(s) will close, including any unsaved SQL drafts.`} busy={removing} onClose={()=>setRemove(null)} onConfirm={()=>{if(removing)return;setRemoving(true);void (async()=>{try{await session.disconnect(remove.id);await databaseCredentials.remove(remove.id);persist(items.filter(x=>x.id!==remove.id));workspace.removeConnectionTabs(remove.id);if(selectedConnectionId===remove.id)setSelectedConnectionId("");setRemove(null);}catch{setStorageError("Unable to remove connection. Its saved password may already have been deleted.");setRemove(null);}finally{setRemoving(false);}})();}}/>}
    {session.prompt && <Dialog open title={`Connect to ${session.prompt.name}`} onClose={session.cancelPrompt}><form onSubmit={e=>{e.preventDefault();session.submitPrompt();}}><label htmlFor="df-session-password">Password (leave empty if none)</label><Input id="df-session-password" type="password" autoFocus autoComplete="off" value={session.password} onChange={e=>session.setPassword(e.target.value)}/><div className="dialog-actions"><Button type="button" onClick={session.cancelPrompt}>Cancel</Button><Button type="submit" variant="primary">Connect</Button></div></form></Dialog>}
    {session.error && <div role="alert" className="px-3 py-2">{session.error}<Button onClick={()=>session.setError("")}>Dismiss</Button></div>}
    {storageError && <div role="alert" className="px-3 py-2">{storageError}<Button onClick={()=>setStorageError("")}>Dismiss</Button></div>}
    {workspace.persistenceError && <div role="alert" className="px-3 py-2">{workspace.persistenceError}</div>}
    <CommandError/>{preferences.statusBar && <StatusBar session={session.sessions[statusConnectionId ?? ""]} connection={items.find(x=>x.id===statusConnectionId)} activeTab={tabs.find(x=>x.id===active)} tabCount={tabs.length} connectionCount={items.length}/>}
    {dialog === "appearance" && <Settings theme={theme} preferences={preferences} onPreview={setPreview} onClose={()=>{setPreview(null);setDialog(null);}} onApply={(p,t)=>{const previous = localStorage.getItem(STORAGE_KEY); persistTheme(t); try { savePreferences(p); } catch (error) { if (previous === null) localStorage.removeItem(STORAGE_KEY); else localStorage.setItem(STORAGE_KEY, previous); throw error; } setPreferences(p);setTheme(t);setPreview(null);}}/>}
    <dialog ref={modal} className={`app-dialog${dialog === "palette" ? " palette-dialog" : dialog === "about" ? " df-about-dialog" : ""}`} aria-label={dialog === "palette" ? "Command palette" : dialog === "appearance" ? "Appearance" : "About Hexora"} onCancel={event => { event.preventDefault(); setDialog(null); }}>
      {dialog === "palette" ? <CommandPalette close={() => setDialog(null)}/> : <>
        <AboutDataForge/>
      </>}
      {dialog !== "palette" && <div className="dialog-actions"><Button variant="primary" onClick={() => setDialog(null)}>Close</Button></div>}
    </dialog>
  </div></CommandProvider>;
}
