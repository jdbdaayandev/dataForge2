import ExecuteSqlFileDialog from '../restore/ExecuteSqlFileDialog';
import SqlDumpDialog, {dumpModes, type DumpMode} from '../backup/SqlDumpDialog';
import { subscribeMetadataChange } from './metadata-events';
import ComparisonDialog from '../comparison/ComparisonDialog';
import {registerToolbarDatabase,selectToolbarTarget} from './toolbar-target';
import RestoreDialog from '../restore/RestoreDialog';
import BackupWizard from '../backup/BackupWizard';
import ImportWizard from '../transfer/ImportWizard';
import ExportWizard from '../transfer/ExportWizard';
import { CreateTableDialog } from './CreateTableDialog';
import { DatabaseDialog } from './DatabaseDialog';
import { protectedDatabase, type DatabaseAction } from './database-ddl';
import { createContext, useContext } from "react";
import type { ObjectIdentity } from "../workspace/useWorkspace";
const ConnectionNamesContext = createContext<Record<string,string>>({});
const ComparisonContext = createContext<(connectionId:string,schema:string)=>void>(()=>{});
const RestoreContext = createContext<(connectionId:string,schema:string)=>void>(()=>{});
const BackupContext = createContext<(connectionId:string,schema:string,table?:string,dump?:DumpMode)=>void>(()=>{});
const ImportContext = createContext<(connectionId:string,schema:string,table:string)=>void>(()=>{});
const ExportContext = createContext<(connectionId:string,schema:string,table:string)=>void>(()=>{});
const CloseDatabaseContext = createContext<(connectionId:string,database:string)=>void>(()=>{});
const NewQueryContext = createContext<(connectionId:string,database:string|null,sql?:string)=>void>(()=>{});
const OpenObjectContext = createContext<(object:ObjectIdentity)=>void>(()=>{});
import { database, type SchemaMetadata } from "../../services/database";
import type { Session } from "./useConnectionSessions";
import { useCallback,useEffect,useRef,useState, type ReactNode, type MouseEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown,ChevronRight,Database,Plus,Search,MoreHorizontal,Pencil,Trash2,Plug,Unplug,Loader2,Folder,FolderOpen,Table2,Eye,Code2,FunctionSquare,Zap,CalendarClock,FolderX,RefreshCw,Copy } from 'lucide-react';
import { Button } from '../../components/ui';
import './explorer-polish.css';
import type { Connection } from './connectionStore';
export default function Explorer({selected,onSelect,items,onNew,onEdit,onRemove,sessions,onConnect,onDisconnect,onOpenObject,onNewContextQuery,onCloseDatabase}:{selected:string;onSelect:(id:string)=>void;items:Connection[];onNew:()=>void;onEdit:(item:Connection)=>void;onRemove:(item:Connection)=>void;sessions:Record<string,Session>;onConnect:(item:Connection)=>void;onDisconnect:(item:Connection)=>void;onOpenObject:(object:ObjectIdentity)=>void;onNewContextQuery:(connectionId:string,database:string|null,sql?:string)=>void;onCloseDatabase:(connectionId:string,database:string)=>void}) {
 const {notice:connectionNotice,copy:copyConnection}=useCopyNotice(); const [search,setSearch]=useState(''); const [expanded,setExpanded]=useState<string[]>([]); const [menu,setMenu]=useState<{item:Connection;x:number;y:number}|null>(null); const ref=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(!menu)return;const close=(e:PointerEvent)=>{if(!ref.current?.contains(e.target as Node))setMenu(null);};const key=(e:KeyboardEvent)=>{if(e.key==='Escape')setMenu(null);};document.addEventListener('pointerdown',close);document.addEventListener('keydown',key);const resize=()=>setMenu(null);window.addEventListener('resize',resize);return()=>{document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',key);window.removeEventListener('resize',resize);};},[menu]);
 const [comparisonTarget,setComparisonTarget]=useState<{connectionId:string;schema:string}|null>(null);
 const [restoreTarget,setRestoreTarget]=useState<{connectionId:string;schema:string}|null>(null);
 const [backupTarget,setBackupTarget]=useState<{connectionId:string;schema:string;table?:string;dump?:DumpMode}|null>(null);
 const [importTarget,setImportTarget]=useState<{connectionId:string;schema:string;table:string}|null>(null);
 const [exportTarget,setExportTarget]=useState<{connectionId:string;schema:string;table:string}|null>(null);
 const [createFor,setCreateFor]=useState<string|null>(null);
 const [refreshes,setRefreshes]=useState<Record<string,number>>({});
 useEffect(()=>subscribeMetadataChange(({connectionId,scope})=>{if(scope==='databases')setRefreshes(old=>({...old,[connectionId]:(old[connectionId]??0)+1}));}),[]);
 const query=search.trim().toLowerCase();
 const filtered=items.filter(x=>!query||sessions[x.id]?.state==="connected"||`${x.name} ${x.host} ${x.username}`.toLowerCase().includes(query));
 const openMenu=(item:Connection,x:number,y:number)=>{selectToolbarTarget(null);onSelect(item.id);setMenu({item,x:Math.max(0,Math.min(x,window.innerWidth-204)),y:Math.max(0,Math.min(y,window.innerHeight-310))});};
 return <ConnectionNamesContext.Provider value={Object.fromEntries(items.map(item=>[item.id,item.name]))}><ComparisonContext.Provider value={(connectionId,schema)=>setComparisonTarget({connectionId,schema})}><RestoreContext.Provider value={(connectionId,schema)=>setRestoreTarget({connectionId,schema})}><BackupContext.Provider value={(connectionId,schema,table,dump)=>setBackupTarget({connectionId,schema,table,dump})}><ImportContext.Provider value={(connectionId,schema,table)=>setImportTarget({connectionId,schema,table})}><ExportContext.Provider value={(connectionId,schema,table)=>setExportTarget({connectionId,schema,table})}><CloseDatabaseContext.Provider value={onCloseDatabase}><NewQueryContext.Provider value={onNewContextQuery}><OpenObjectContext.Provider value={onOpenObject}><div className="explorer"><div className="explorer-heading"><h2>CONNECTIONS</h2><Button size="icon" variant="ghost" aria-label="New connection" onClick={onNew}><Plus/></Button></div><label className="explorer-search"><Search size={14}/><input aria-label="Search explorer" placeholder="Search explorer" value={search} onChange={e=>setSearch(e.target.value)}/>{search&&<button type="button" aria-label="Clear search" onClick={()=>setSearch('')}>×</button>}</label>
 <div className="flex-1 min-h-0 overflow-auto px-1 py-2" aria-label="Saved connections">{filtered.length===0?<div className="explorer-empty"><Database size={28}/><span>{items.length?'No matching connections':'No connections'}</span></div>:filtered.map(item=>{const open=expanded.includes(item.id);const state=sessions[item.id]?.state??"disconnected";return <div key={item.id}><div className={`df-explorer-row ${selected===item.id?'is-selected':''}`} onContextMenu={e=>{e.preventDefault();openMenu(item,e.clientX,e.clientY);}}><button className="df-explorer-row-main" aria-expanded={open} onDoubleClick={()=>{setExpanded(old=>old.includes(item.id)?old:[...old,item.id]);if(state==="disconnected"||state==="unavailable")onConnect(item);}} onClick={()=>{selectToolbarTarget(null);onSelect(item.id);setExpanded(old=>open?old.filter(id=>id!==item.id):[...old,item.id]);}}>{open?<ChevronDown size={14}/>:<ChevronRight size={14}/>}<span className="df-explorer-db"><Database size={16}/><i data-state={state} aria-hidden="true"/></span><span className="truncate">{item.name}</span>{(state==="connecting"||state==="disconnecting")&&<Loader2 size={12} className="df-session-spinner"/>}</button><button aria-label={`Actions for ${item.name}`} className="df-explorer-more" onClick={e=>{const r=e.currentTarget.getBoundingClientRect();openMenu(item,r.left,r.bottom);}}><MoreHorizontal size={15}/></button></div>{state==="connected"?<LazySchemaList connectionId={item.id} active={open} query={`${item.name} ${item.host} ${item.username}`.toLowerCase().includes(query)?"":query} refresh={refreshes[item.id]??0}/>:open&&<div className="df-explorer-details"><div className="truncate">{item.host}:{item.port}</div><div>{state}{sessions[item.id]?.version?` · ${sessions[item.id].version}`:""}</div></div>}</div>;})}</div><div className="explorer-footer">{query?"Filtering loaded objects · ":""}{items.length} connection{items.length===1?'':'s'}</div>
 {createFor&&<DatabaseDialog action="create" connectionId={createFor} onClose={()=>setCreateFor(null)} onDone={()=>{setRefreshes(old=>({...old,[createFor]:(old[createFor]??0)+1}));setExpanded(old=>old.includes(createFor)?old:[...old,createFor]);setCreateFor(null);}}/>}{connectionNotice&&<div className="df-schema-message" role="status">{connectionNotice}</div>}{menu&&<div ref={ref} className="df-explorer-context" style={{left:menu.x,top:menu.y}}><button className="df-explorer-context-item" disabled={sessions[menu.item.id]?.state==="connecting"||sessions[menu.item.id]?.state==="disconnecting"} onClick={()=>{if(sessions[menu.item.id]?.state==="connected")onDisconnect(menu.item);else onConnect(menu.item);setMenu(null);}}>{sessions[menu.item.id]?.state==="connected"?<Unplug size={14}/>:<Plug size={14}/>} {sessions[menu.item.id]?.state==="connected"?"Disconnect":sessions[menu.item.id]?.state==="unavailable"?"Reconnect":"Connect"}</button><button className="df-explorer-context-item" disabled={sessions[menu.item.id]?.state!=="connected"} onClick={()=>{const id=menu.item.id;setRefreshes(old=>({...old,[id]:(old[id]??0)+1}));setExpanded(old=>old.includes(id)?old:[...old,id]);setMenu(null);}}><RefreshCw size={14}/>Refresh databases</button><button className="df-explorer-context-item" disabled={sessions[menu.item.id]?.state!=="connected"} onClick={()=>{setCreateFor(menu.item.id);setMenu(null);}}><Plus size={14}/>Create Database</button><button className="df-explorer-context-item" onClick={()=>{onNewContextQuery(menu.item.id,null);setMenu(null);}}><Code2 size={14}/>New Query</button><button className="df-explorer-context-item" onClick={()=>{const id=menu.item.id;setExpanded(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id]);setMenu(null);}}><Folder size={14}/>{expanded.includes(menu.item.id)?"Collapse connection":"Expand connection"}</button><button className="df-explorer-context-item" onClick={()=>{copyConnection(menu.item.name);setMenu(null);}}><Copy size={14}/>Copy connection name</button><button className="df-explorer-context-item" onClick={()=>{onEdit(menu.item);setMenu(null);}}><Pencil size={14}/>Edit connection</button><button className="df-explorer-context-item is-danger" onClick={()=>{onRemove(menu.item);setMenu(null);}}><Trash2 size={14}/>Remove connection</button></div>}</div></OpenObjectContext.Provider></NewQueryContext.Provider></CloseDatabaseContext.Provider>{exportTarget&&<ExportWizard {...exportTarget} onClose={()=>setExportTarget(null)}/>}</ExportContext.Provider>{importTarget&&<ImportWizard {...importTarget} onClose={()=>setImportTarget(null)}/>}</ImportContext.Provider>{backupTarget&&(backupTarget.dump?<SqlDumpDialog connectionId={backupTarget.connectionId} schema={backupTarget.schema} table={backupTarget.table} mode={backupTarget.dump} onClose={()=>setBackupTarget(null)}/>:<BackupWizard connectionId={backupTarget.connectionId} schema={backupTarget.schema} table={backupTarget.table} onClose={()=>setBackupTarget(null)}/>)}</BackupContext.Provider>{restoreTarget&&<RestoreDialog {...restoreTarget} onClose={()=>setRestoreTarget(null)}/>}</RestoreContext.Provider>{comparisonTarget&&<ComparisonDialog {...comparisonTarget} connectionNames={Object.fromEntries(items.map(item=>[item.id,item.name]))} onClose={()=>setComparisonTarget(null)}/>}</ComparisonContext.Provider></ConnectionNamesContext.Provider>;
}


// Keep metadata mounted after the first expansion, but never load a hidden connection initially.
function LazySchemaList({ connectionId, active, query, refresh }: { connectionId: string; active: boolean; query:string; refresh:number }) {
    const [visited, setVisited] = useState(active);
    useEffect(() => { if (active) setVisited(true); }, [active]);
    return active || visited ? <div hidden={!active}><SchemaList connectionId={connectionId} query={query} refresh={refresh}/></div> : null;
}

// Share an in-flight request across effect replays (including React StrictMode).
function useMetadataRequest<T>(key: string) {
    const request = useRef<{ key: string; promise: Promise<T> } | null>(null);
    return useCallback((load: () => Promise<T>) => {
        if (!request.current || request.current.key !== key) {
            request.current = { key, promise: Promise.resolve().then(load) };
        }
        return request.current.promise;
    }, [key]);
}

function SchemaList({ connectionId, query, refresh }: { connectionId: string; query:string; refresh:number }) {
    const [schemas, setSchemas] = useState<SchemaMetadata[]>([]);
    const [selectedSchema, setSelectedSchema] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [revision, setRevision] = useState(0);

    const request = useMetadataRequest<SchemaMetadata[]>(JSON.stringify([connectionId, revision, refresh]));
    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        setError("");
        request(() => database.mysqlSchemas(connectionId)).then((result) => {
            if (!cancelled) setSchemas(result);
        }).catch((cause: unknown) => {
            if (!cancelled) {
                setSchemas([]);
                setError(typeof cause === "string" ? cause : "Unable to load databases.");
            }
        }).finally(() => {
            if (!cancelled) setLoading(false);
        });
        return () => { cancelled = true; };
    }, [connectionId, revision, refresh, request]);

    return (
        <div className="df-schema-list" aria-busy={loading}>
            {loading && (
                <div className="df-schema-message" role="status">
                    <Loader2 size={12} className="df-session-spinner" /> Loading databases…
                </div>
            )}
            {error ? (
                <div className="df-schema-message" role="alert">
                    <span>{error}</span>
                    <button type="button" className="df-schema-retry" onClick={() => setRevision(n => n + 1)}>Retry</button>
                </div>
            ) : !loading && schemas.length === 0 ? (
                <div className="df-schema-message">No visible databases</div>
            ) : schemas.map(schema => (
                <SchemaNode key={schema.name} schema={schema} connectionId={connectionId} onChanged={()=>setRevision(n=>n+1)} query={query} selected={selectedSchema === schema.name} onSelect={() => setSelectedSchema(schema.name)} />
            ))}
        </div>
    );
}

const objectFolders = ["Tables", "Views", "Procedures", "Functions", "Triggers", "Events"] as const;

function SchemaNode({ schema, connectionId, query, selected, onSelect, onChanged }: {
    schema: SchemaMetadata; connectionId: string; query:string; selected: boolean; onSelect: () => void; onChanged:()=>void;
}) {
    const connectionNames=useContext(ConnectionNamesContext);
    const [action,setAction]=useState<DatabaseAction|null>(null);
    const newQuery = useContext(NewQueryContext);
    const closeDatabaseTabs = useContext(CloseDatabaseContext);
    const [opened, setOpened] = useState(false);
    const openComparison=useContext(ComparisonContext);
    const openRestore=useContext(RestoreContext);
    const [sqlFileOpen,setSqlFileOpen]=useState(false);
    const openBackup=useContext(BackupContext);
    const [expanded, setExpanded] = useState(false);
    const [revision, setRevision] = useState(0);
    const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
    const [notice, setNotice] = useState("");
    const menuRef = useRef<HTMLDivElement>(null);
    const rowRef = useRef<HTMLButtonElement>(null);

    const toolbarImport=useContext(ImportContext);
    const toolbarExport=useContext(ExportContext);
    const toolbarActions=useRef({openComparison,openBackup,openRestore,toolbarImport,toolbarExport});
    toolbarActions.current={openComparison,openBackup,openRestore,toolbarImport,toolbarExport};
    useEffect(()=>{if(!opened)return;return registerToolbarDatabase(connectionId,schema.name,{compare:()=>toolbarActions.current.openComparison(connectionId,schema.name),backup:()=>toolbarActions.current.openBackup(connectionId,schema.name),restore:()=>toolbarActions.current.openRestore(connectionId,schema.name),refresh:()=>setRevision(v=>v+1),importTable:t=>toolbarActions.current.toolbarImport(connectionId,schema.name,t),exportTable:t=>toolbarActions.current.toolbarExport(connectionId,schema.name,t)});},[opened,connectionId,schema.name]);
    const openDatabase = () => { selectToolbarTarget({connectionId,schema:schema.name}); setOpened(true); setExpanded(true); setMenu(null); };
    const closeDatabase = () => { selectToolbarTarget(null); closeDatabaseTabs(connectionId, schema.name); setOpened(false); setExpanded(false); setMenu(null); setNotice(""); };
    const showMenu = (x: number, y: number) => {
        selectToolbarTarget({connectionId,schema:schema.name}); onSelect();
        setMenu({ x: Math.max(0, Math.min(x, window.innerWidth - 204)), y: Math.max(0, Math.min(y, window.innerHeight - 270)) });
    };
    useEffect(() => {
        if (!menu) return;
        const outside = (e: PointerEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(null); };
        const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setMenu(null); rowRef.current?.focus(); } };
        const close = () => setMenu(null);
        document.addEventListener("pointerdown", outside);
        document.addEventListener("keydown", key);
        window.addEventListener("resize", close);
        window.addEventListener("scroll", close, true);
        return () => {
            document.removeEventListener("pointerdown", outside);
            document.removeEventListener("keydown", key);
            window.removeEventListener("resize", close);
            window.removeEventListener("scroll", close, true);
        };
    }, [menu]);

    return (
        <div className="df-schema-node" hidden={!!query && !opened && !schema.name.toLowerCase().includes(query)}>
            <div className={`df-schema-entry ${selected ? "is-selected" : ""}`} onContextMenu={e => { e.preventDefault(); showMenu(e.clientX, e.clientY); }}>
                {opened ? <button type="button" className="df-schema-chevron" aria-label={`${expanded ? "Collapse" : "Expand"} ${schema.name}`} aria-expanded={expanded} onClick={() => setExpanded(v => !v)}>{expanded ? <ChevronDown size={12}/> : <ChevronRight size={12}/>}</button> : <span className="df-schema-chevron" aria-hidden="true"/>}
                <button ref={rowRef} type="button" className="df-schema-name" title={schema.name} aria-label={`${schema.name}, ${opened ? "open" : "closed"}`} aria-pressed={selected}
                    onClick={()=>{selectToolbarTarget({connectionId,schema:schema.name});onSelect();}} onDoubleClick={openDatabase}
                    onKeyDown={e => {
                        if (e.key === "Enter") { e.preventDefault(); onSelect(); openDatabase(); }
                        if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) { e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); showMenu(r.left, r.bottom); }
                    }}>
                    <Database size={13} className={opened ? "df-schema-user" : "df-schema-system"}/>
                    <span className="truncate">{schema.name}</span>
                </button>
            </div>
            {action&&<DatabaseDialog action={action} connectionId={connectionId} initialName={schema.name} onClose={()=>setAction(null)} onDone={()=>{if(action==='drop')closeDatabase();setAction(null);onChanged();}}/>}
            {notice && <div className="df-schema-message" role="status">{notice}</div>}
            {opened && <div hidden={!expanded}><div className="df-object-folders" key={revision}>
                {objectFolders.map(folder => <ObjectFolder key={folder} name={folder} connectionId={connectionId} schema={schema.name} query={schema.name.toLowerCase().includes(query)?"":query}/>)}
            </div></div>}
            {sqlFileOpen&&<ExecuteSqlFileDialog connectionName={connectionNames[connectionId]??connectionId} connectionId={connectionId} schema={schema.name} onClose={()=>setSqlFileOpen(false)} onChanged={()=>{setRevision(v=>v+1);onChanged();}}/>}
            {menu && createPortal(<div ref={menuRef} className="df-explorer-context" style={{left:menu.x,top:menu.y}}>
                <button disabled={!opened||schema.system||protectedDatabase(schema.name)} className="df-explorer-context-item" onClick={()=>{setMenu(null);setSqlFileOpen(true);}}><Code2 size={14}/>Execute SQL File...</button>
                <button disabled={!opened} className="df-explorer-context-item" onClick={()=>{if(!opened)return;setMenu(null);openRestore(connectionId,schema.name);}}><Database size={14}/>Restore Database</button>
                
                <button disabled={!opened} className="df-explorer-context-item" onClick={()=>{if(!opened)return;setMenu(null);openBackup(connectionId,schema.name);}}><Database size={14}/>Backup Database</button><DumpSubmenu choose={mode=>{setMenu(null);openBackup(connectionId,schema.name,undefined,mode);}}/>
                <button className="df-explorer-context-item" disabled={opened} onClick={openDatabase}><FolderOpen size={14}/>Open Database</button>
                <button className="df-explorer-context-item" disabled={!opened} onClick={closeDatabase}><FolderX size={14}/>Close Database</button>
                <button className="df-explorer-context-item" onClick={()=>{openDatabase();newQuery(connectionId,schema.name);}}><Code2 size={14}/>New Query</button>
                <div className="df-schema-menu-divider"/>
                <button className="df-explorer-context-item" disabled={schema.system||protectedDatabase(schema.name)} onClick={()=>{setMenu(null);setAction('alter');}}><Pencil size={14}/>Alter Database</button>
                <button className="df-explorer-context-item is-danger" disabled={schema.system||protectedDatabase(schema.name)} onClick={()=>{setMenu(null);setAction('drop');}}><Trash2 size={14}/>Drop Database</button>
                <button className="df-explorer-context-item" disabled={!opened} onClick={() => { setRevision(v => v + 1); setMenu(null); }}><RefreshCw size={14}/>Refresh</button>
                <button className="df-explorer-context-item" onClick={() => { setMenu(null); navigator.clipboard.writeText(schema.name).then(() => setNotice("Database name copied.")).catch(() => setNotice("Unable to copy database name.")); }}><Copy size={14}/>Copy Database Name</button>
            </div>, document.body)}
        </div>
    );
}

// Shared portal menu for folders and individual objects.
type MenuAction = { label: string; icon: ReactNode; run: () => void; disabled?: boolean; dump?: (mode:DumpMode)=>void };
function useNodeMenu() {
    const [position, setPosition] = useState<{x:number;y:number}|null>(null);
    const trigger = useRef<HTMLElement|null>(null);
    const show = (e: MouseEvent<HTMLElement>) => {
        e.preventDefault(); e.stopPropagation(); trigger.current = e.currentTarget;
        setPosition({x:e.clientX,y:e.clientY});
    };
    const key = (e: ReactKeyboardEvent<HTMLElement>) => {
        if (e.key !== "ContextMenu" && !(e.shiftKey && e.key === "F10")) return;
        e.preventDefault(); e.stopPropagation(); trigger.current = e.currentTarget;
        const r = e.currentTarget.getBoundingClientRect(); setPosition({x:r.left,y:r.bottom});
    };
    const close = useCallback((restore = false) => { setPosition(null); if (restore) trigger.current?.focus(); }, []);
    return {position, show, key, close};
}
function NodeMenu({position, actions, close}: {position:{x:number;y:number}; actions:MenuAction[]; close:(restore?:boolean)=>void}) {
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const outside = (e:PointerEvent) => { if (!ref.current?.contains(e.target as Node)) close(); };
        const dismiss = () => close();
        document.addEventListener("pointerdown",outside);
        window.addEventListener("resize",dismiss);
        window.addEventListener("scroll",dismiss,true);
        ref.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
        return () => { document.removeEventListener("pointerdown",outside); window.removeEventListener("resize",dismiss); window.removeEventListener("scroll",dismiss,true); };
    },[close]);
    return createPortal(<div ref={ref} role="menu" aria-label="Explorer actions" className="df-explorer-context" style={{left:Math.max(0,Math.min(position.x,window.innerWidth-204)),top:Math.max(0,Math.min(position.y,window.innerHeight-actions.length*34-12))}} onKeyDown={e=>{
        if(e.key==="Escape" || e.key==="Tab") { e.preventDefault(); close(true); return; }
        if(!["ArrowDown","ArrowUp","Home","End"].includes(e.key)) return;
        e.preventDefault(); const buttons=Array.from(ref.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")??[]); if(!buttons.length)return;
        const i=buttons.indexOf(document.activeElement as HTMLButtonElement);
        buttons[e.key==="Home"?0:e.key==="End"?buttons.length-1:(i+(e.key==="ArrowDown"?1:-1)+buttons.length)%buttons.length]?.focus();
    }}>{actions.map(action=>action.dump?<DumpSubmenu key={action.label} choose={mode=>{close(true);action.dump?.(mode);}}/>:<button key={action.label} role="menuitem" type="button" className="df-explorer-context-item" disabled={action.disabled} onClick={()=>{close(true);action.run();}}>{action.icon}{action.label}</button>)}</div>,document.body);
}
function quoteIdentifier(name:string) { return "`" + name.replace(/`/g,"``") + "`"; }
function useCopyNotice() {
    const [notice,setNotice]=useState("");
    const copy=(value:string)=>{ Promise.resolve().then(()=>navigator.clipboard.writeText(value)).then(()=>setNotice("Copied to clipboard.")).catch(()=>setNotice("Unable to copy to clipboard.")); };
    useEffect(()=>{if(!notice)return;const timer=window.setTimeout(()=>setNotice(""),2500);return()=>window.clearTimeout(timer);},[notice]);
    return {notice,copy};
}
function ObjectFolder({ name, connectionId, schema, query }: { name: typeof objectFolders[number]; connectionId: string; schema: string; query:string }) {
    const [expanded, setExpanded] = useState(false);
    const [visited, setVisited] = useState(false);
    const [refresh, setRefresh] = useState(0);
    const menu = useNodeMenu();
    const [creating,setCreating]=useState(false);
    const {notice,copy} = useCopyNotice();
    return (
        <div>
            <button type="button" className="df-object-folder df-tree-toggle"
                aria-expanded={expanded} onContextMenu={menu.show} onKeyDown={menu.key} onClick={() => { setVisited(true); setExpanded(value => !value); }}>
                {expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                {expanded ? <FolderOpen size={13} className="df-object-folder-icon" /> : <Folder size={13} className="df-object-folder-icon" />}
                <span className="truncate">{name}</span>
            </button>
            {creating&&<CreateTableDialog connectionId={connectionId} schema={schema} onClose={()=>setCreating(false)} onDone={()=>{setCreating(false);setVisited(true);setExpanded(true);setRefresh(n=>n+1);}}/>}
            {menu.position && <NodeMenu position={menu.position} close={menu.close} actions={[
                ...(name==='Tables'&&!protectedDatabase(schema)?[{label:"New Table",icon:<Plus size={14}/>,run:()=>setCreating(true)}]:[]),
                {label:expanded?"Collapse folder":"Expand folder",icon:expanded?<Folder size={14}/>:<FolderOpen size={14}/>,run:()=>{setVisited(true);setExpanded(v=>!v);}},
                {label:"Refresh folder",icon:<RefreshCw size={14}/>,run:()=>{setVisited(true);setExpanded(true);setRefresh(n=>n+1);}},
                {label:"Copy folder name",icon:<Copy size={14}/>,run:()=>copy(name)}
            ]}/>}
            {notice && <div className="df-schema-message" role="status">{notice}</div>}
            {visited && <div hidden={!expanded}><ObjectList key={refresh} connectionId={connectionId} schema={schema} kind={name} query={name.toLowerCase().includes(query)?"":query} /></div>}
        </div>
    );
}

function ObjectList({ connectionId, schema, kind, query }: { connectionId: string; schema: string; kind: typeof objectFolders[number]; query:string }) {
    const [objects, setObjects] = useState<string[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [revision, setRevision] = useState(0);
    useEffect(() => subscribeMetadataChange(change => {
        if (change.connectionId === connectionId && change.scope === 'objects') setRevision(n => n + 1);
    }), [connectionId]);
    const request = useMetadataRequest<string[]>(JSON.stringify([connectionId, schema, kind, revision]));
    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        setError("");
        request(() => ({ Tables: database.mysqlTables, Views: database.mysqlViews, Procedures: database.mysqlProcedures, Functions: database.mysqlFunctions, Triggers: database.mysqlTriggers, Events: database.mysqlEvents }[kind](connectionId, schema))).then(result => {
            if (!cancelled) setObjects(result);
        }).catch((cause: unknown) => {
            if (!cancelled) {
                setObjects([]);
                setError(typeof cause === "string" ? cause : `Unable to load ${kind.toLowerCase()}.`);
            }
        }).finally(() => {
            if (!cancelled) setLoading(false);
        });
        return () => { cancelled = true; };
    }, [connectionId, schema, kind, revision, request]);
    return <div className="df-table-list" aria-busy={loading}>
        {loading ? <div className="df-schema-message" role="status"><Loader2 size={12} className="df-session-spinner"/> Loading {kind.toLowerCase()}…</div>
        : error ? <div className="df-schema-message" role="alert"><span>{error}</span><button type="button" className="df-schema-retry" onClick={() => setRevision(n => n + 1)}>Retry</button></div>
        : objects.length === 0 ? <div className="df-schema-message">No visible {kind.toLowerCase()}</div>
        : !objects.some(name=>name.toLowerCase().includes(query)) ? <div className="df-schema-message">No matching {kind.toLowerCase()}</div> : objects.filter(name=>name.toLowerCase().includes(query)).map(name => <ObjectNode key={name} connectionId={connectionId} name={name} schema={schema} kind={kind}/>)}
    </div>;
}

function ObjectNode({name,schema,kind,connectionId}:{connectionId:string;name:string;schema:string;kind:typeof objectFolders[number]}) {
    const openBackup=useContext(BackupContext);
    const openExport=useContext(ExportContext);
    const openImport=useContext(ImportContext);
    const menu=useNodeMenu();
    const {notice,copy}=useCopyNotice();
    const openObject=useContext(OpenObjectContext);
    const newQuery=useContext(NewQueryContext);
    const selectTarget=()=>selectToolbarTarget({connectionId,schema,...(kind==="Tables"?{table:name}:{})});
    const open=()=>{selectTarget();openObject({connectionId,database:schema,objectKind:kind,name});};
    const qualified=quoteIdentifier(schema)+"."+quoteIdentifier(name);
    const actions:MenuAction[]=[
        {label:"Open Object",icon:<FolderOpen size={14}/>,run:open},
        {label:"Copy name",icon:<Copy size={14}/>,run:()=>copy(name)},
        {label:"Copy qualified name",icon:<Copy size={14}/>,run:()=>copy(qualified)}
    ];
    if(kind==="Tables" || kind==="Views") actions.push({label:"Copy SELECT statement",icon:<Code2 size={14}/>,run:()=>copy(`SELECT * FROM ${qualified} LIMIT 100;`)});
    if(kind==="Tables" || kind==="Views") actions.push({label:"New SELECT Query",icon:<Code2 size={14}/>,run:()=>newQuery(connectionId,schema,`SELECT * FROM ${qualified} LIMIT 100;`)});
    if(kind==="Tables") actions.push({label:"Export Data",icon:<Copy size={14}/>,run:()=>openExport(connectionId,schema,name)});
    if(kind==="Tables") actions.push({label:"Dump SQL File",icon:<Code2 size={14}/>,run:()=>{},dump:mode=>openBackup(connectionId,schema,name,mode)});
    if(kind==="Tables") actions.push({label:"Import Data",icon:<FolderOpen size={14}/>,run:()=>openImport(connectionId,schema,name)});
    const ddlKind={Tables:"TABLE",Views:"VIEW",Procedures:"PROCEDURE",Functions:"FUNCTION",Triggers:"TRIGGER",Events:"EVENT"}[kind];
    actions.push({label:"Copy SHOW CREATE SQL",icon:<Code2 size={14}/>,run:()=>copy(`SHOW CREATE ${ddlKind} ${qualified};`)});
    actions.push({label:"New SHOW CREATE Query",icon:<Code2 size={14}/>,run:()=>newQuery(connectionId,schema,`SHOW CREATE ${ddlKind} ${qualified};`)});
    return <div><button type="button" className="df-table-node df-object-action-node" title={name} onClick={selectTarget} onDoubleClick={open} onContextMenu={event=>{selectTarget();menu.show(event);}} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();open();}else menu.key(e);}}>{kind === "Tables" ? <Table2 size={13}/> : kind === "Views" ? <Eye size={13} className="df-view-icon"/> : kind === "Procedures" ? <Code2 size={13} className="df-procedure-icon"/> : kind === "Functions" ? <FunctionSquare size={13} className="df-function-icon"/> : kind === "Triggers" ? <Zap size={13} className="df-trigger-icon"/> : <CalendarClock size={13} className="df-event-icon"/>}<span className="truncate">{name}</span></button>
        {menu.position && <NodeMenu position={menu.position} actions={actions} close={menu.close}/>}
        {notice && <div className="df-schema-message" role="status">{notice}</div>}
    </div>;
}

function DumpSubmenu({choose}:{choose:(mode:DumpMode)=>void}) {
 const [position,setPosition]=useState<{left:number;top:number}|null>(null);
 const trigger=useRef<HTMLButtonElement>(null), panel=useRef<HTMLDivElement>(null);
 function open(focus=false){const r=trigger.current?.getBoundingClientRect();if(!r)return;setPosition({left:r.right+204<=window.innerWidth?r.right:Math.max(0,r.left-200),top:Math.max(4,Math.min(r.top,window.innerHeight-116))});if(focus)requestAnimationFrame(()=>panel.current?.querySelector('button')?.focus());}
 return <div onMouseEnter={()=>open()} onMouseLeave={()=>setPosition(null)} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))setPosition(null);}}><button ref={trigger} type="button" className="df-explorer-context-item" aria-haspopup="menu" aria-expanded={!!position} onClick={()=>open(true)} onKeyDown={e=>{if(e.key==='ArrowRight'){e.preventDefault();e.stopPropagation();open(true);}}}><Code2 size={14}/>Dump SQL File<ChevronRight size={14} style={{marginLeft:'auto'}}/></button>{position&&<div ref={panel} role="menu" aria-label="Dump SQL File" className="df-explorer-context" style={{...position,zIndex:51}} onKeyDown={e=>{if(e.key==='ArrowLeft'){e.preventDefault();e.stopPropagation();setPosition(null);trigger.current?.focus();}}}>{dumpModes.map(item=><button key={item.mode} type="button" role="menuitem" className="df-explorer-context-item" onClick={()=>choose(item.mode)}>{item.label}</button>)}</div>}</div>;
}
