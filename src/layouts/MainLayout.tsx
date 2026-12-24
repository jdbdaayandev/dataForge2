import { useConnectionSessions } from "../features/explorer/useConnectionSessions";
import { Dialog, Input } from "../components/ui";
import { databaseCredentials } from "../services/database";
import Settings from "../features/settings/Settings";
import {loadPreferences,savePreferences} from "../features/settings/preferences";
import ConnectionDialog from "../features/explorer/ConnectionDialog";
import { loadConnections, saveConnections, type Connection } from "../features/explorer/connectionStore";
import { ConfirmDialog } from "../components/ui";
import BrandLogo from "../components/BrandLogo";
import { Button } from "../components/ui";
import { useEffect, useRef, useState } from "react";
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
  const [tabs,setTabs] = useState<{id:string;title:string;sql:string}[]>([]);
  const [active,setActive] = useState("home");
  const [selectedConnectionId,setSelectedConnectionId] = useState("");
  const counter = useRef(0);
  const newTab = () => { const n=++counter.current; const id=`query-${n}`;setTabs(t=>[...t,{id,title:`Query ${n}`,sql:""}]);setActive(id); };
  const closeTab = (id:string) => { const tab=tabs.find(t=>t.id===id);if(tab?.sql.trim()&&!window.confirm(`Discard unsaved SQL in ${tab.title}?`))return;const next=tabs.filter(t=>t.id!==id);setTabs(next);if(active===id)setActive(next[next.length-1]?.id??"home"); };
  const closeMany = (keep:string|null) => {if(tabs.some(t=>t.id!==keep&&t.sql.trim())&&!window.confirm("Discard unsaved SQL in the closing tabs?"))return;setTabs(t=>t.filter(x=>x.id===keep));setActive(keep??"home");};
  const modal = useRef<HTMLDialogElement>(null);
  const toggleSidebar = () => { const next = {...preferences, sidebar: !preferences.sidebar}; savePreferences(next); setPreferences(next); };
  useEffect(() => {
    if (dialog && dialog !== "appearance" && !modal.current?.open) modal.current?.showModal();
    if ((!dialog || dialog === "appearance") && modal.current?.open) modal.current.close();
  }, [dialog]);
  const handlers: CommandHandlers = {
    'query.new': newTab,
    ...(active!=="home" ? {'tab.close':()=>closeTab(active)} : {}),
    ...(tabs.length ? {'tab.closeAll':()=>closeMany(null),'tab.closeOthers':()=>closeMany(active), 'tab.next':()=>{const ids=['home',...tabs.map(t=>t.id)];setActive(ids[(ids.indexOf(active)+1)%ids.length]);}} : {}),
    'connection.new': () => setEditor('new'),
    'view.sidebar': toggleSidebar,
    'view.appearance': () => setDialog('appearance'),
    'help.about': () => setDialog('about'),
    'command.palette': () => setDialog('palette'),
    ...(isDesktop ? {'window.minimize': desktop.minimize, 'window.maximize': desktop.toggleMaximize, 'window.exit': desktop.close} : {}),
  };
  return <CommandProvider handlers={handlers} modalOpen={dialog !== null || editor !== null || remove !== null || session.prompt !== null}><div className={`app-shell flex h-full flex-col overflow-hidden bg-background text-foreground ${preferences.density === "comfortable" ? "df-comfortable" : ""}`} style={{fontSize:preferences.fontSize}}>
    <TitleBar/>
    <MenuBar theme={theme} setTheme={setTheme} sidebarVisible={sidebarVisible}/>
    {preferences.toolbar && <Toolbar sidebarVisible={sidebarVisible}/>}
    <WorkspaceLayout preferences={preferences} selectedConnectionId={selectedConnectionId} onSelectConnection={setSelectedConnectionId} tabs={tabs} active={active} onActivate={setActive} onCloseTab={closeTab} onNewTab={newTab} onSql={(id,sql)=>setTabs(t=>t.map(x=>x.id===id?{...x,sql}:x))} sidebarVisible={sidebarVisible} items={items} onNew={()=>setEditor("new")} sessions={session.sessions} onConnect={item=>void session.connect(item)} onDisconnect={item=>void session.disconnect(item.id).catch(e=>session.setError(String(e)))} onEdit={item=>{void session.disconnect(item.id).then(()=>setEditor(item)).catch(e=>session.setError(String(e)));}} onRemove={setRemove}/>
    {editor && <ConnectionDialog initial={editor === "new" ? undefined : editor} onClose={()=>setEditor(null)} onSave={item=>{persist(items.some(x=>x.id===item.id)?items.map(x=>x.id===item.id?item:x):[...items,item]);setEditor(null);}}/>}
    {remove && <ConfirmDialog open title="Remove connection" danger message={`Remove ${remove.name} from saved connections? No database data will be deleted.`} busy={removing} onClose={()=>setRemove(null)} onConfirm={()=>{if(removing)return;setRemoving(true);void (async()=>{try{await session.disconnect(remove.id);await databaseCredentials.remove(remove.id);persist(items.filter(x=>x.id!==remove.id));if(selectedConnectionId===remove.id)setSelectedConnectionId("");setRemove(null);}catch{setStorageError("Unable to remove connection. Its saved password may already have been deleted.");setRemove(null);}finally{setRemoving(false);}})();}}/>}
    {session.prompt && <Dialog open title={`Connect to ${session.prompt.name}`} onClose={session.cancelPrompt}><form onSubmit={e=>{e.preventDefault();session.submitPrompt();}}><label htmlFor="df-session-password">Password (leave empty if none)</label><Input id="df-session-password" type="password" autoFocus autoComplete="off" value={session.password} onChange={e=>session.setPassword(e.target.value)}/><div className="dialog-actions"><Button type="button" onClick={session.cancelPrompt}>Cancel</Button><Button type="submit" variant="primary">Connect</Button></div></form></Dialog>}
    {session.error && <div role="alert" className="px-3 py-2">{session.error}<Button onClick={()=>session.setError("")}>Dismiss</Button></div>}
    {storageError && <div role="alert" className="px-3 py-2">{storageError}<Button onClick={()=>setStorageError("")}>Dismiss</Button></div>}
    <CommandError/>{preferences.statusBar && <StatusBar session={session.sessions[selectedConnectionId]} connection={items.find(x=>x.id===selectedConnectionId)} activeTab={tabs.find(x=>x.id===active)} tabCount={tabs.length} connectionCount={items.length}/>}
    {dialog === "appearance" && <Settings theme={theme} preferences={preferences} onPreview={setPreview} onClose={()=>{setPreview(null);setDialog(null);}} onApply={(p,t)=>{const previous = localStorage.getItem(STORAGE_KEY); persistTheme(t); try { savePreferences(p); } catch (error) { if (previous === null) localStorage.removeItem(STORAGE_KEY); else localStorage.setItem(STORAGE_KEY, previous); throw error; } setPreferences(p);setTheme(t);setPreview(null);}}/>}
    <dialog ref={modal} className={`app-dialog${dialog === "palette" ? " palette-dialog" : ""}`} aria-label={dialog === "palette" ? "Command palette" : dialog === "appearance" ? "Appearance" : "About DataForge"} onCancel={event => { event.preventDefault(); setDialog(null); }}>
      {dialog === "palette" ? <CommandPalette close={() => setDialog(null)}/> : <>
        <div className="about-brand"><BrandLogo size={48}/><h2>DataForge</h2></div>
        <p>Database Management Studio</p><p>Version 2.0.0 · Tauri 2</p><p>Developed by JDBD</p>
      </>}
      {dialog !== "palette" && <div className="dialog-actions"><Button variant="primary" onClick={() => setDialog(null)}>Close</Button></div>}
    </dialog>
  </div></CommandProvider>;
}
