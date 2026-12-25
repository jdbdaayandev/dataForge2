const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const files=['src/features/explorer/Explorer.tsx','src/layouts/MainLayout.tsx'];
const [explorer,main]=files.map(p=>fs.readFileSync(path.join(root,p),'utf8'));
function replace(s,a,b){if(s.split(a).length!==2)throw Error('Expected unique anchor: '+a);return s.replace(a,b);}
let e=explorer,m=main;
if(!e.includes('registerToolbarDatabase')){
 e="import {registerToolbarDatabase,selectToolbarTarget} from './toolbar-target';\n"+e;
 e=replace(e,'const openMenu=(item:Connection,x:number,y:number)=>{onSelect(item.id);','const openMenu=(item:Connection,x:number,y:number)=>{selectToolbarTarget(null);onSelect(item.id);');
 e=replace(e,'onClick={()=>{onSelect(item.id);setExpanded','onClick={()=>{selectToolbarTarget(null);onSelect(item.id);setExpanded');
 e=replace(e,'const openDatabase = () => { setOpened(true);','const openDatabase = () => { selectToolbarTarget({connectionId,schema:schema.name}); setOpened(true);');
 e=replace(e,'const closeDatabase = () => { closeDatabaseTabs','const closeDatabase = () => { selectToolbarTarget(null); closeDatabaseTabs');
 e=replace(e,'const showMenu = (x: number, y: number) => {\n        onSelect();','const showMenu = (x: number, y: number) => {\n        selectToolbarTarget({connectionId,schema:schema.name}); onSelect();');
 e=replace(e,'onClick={onSelect} onDoubleClick={openDatabase}','onClick={()=>{selectToolbarTarget({connectionId,schema:schema.name});onSelect();}} onDoubleClick={openDatabase}');
 e=replace(e,'const openDatabase = () =>','const toolbarImport=useContext(ImportContext);\n    const toolbarExport=useContext(ExportContext);\n    const toolbarActions=useRef({openBackup,openRestore,toolbarImport,toolbarExport});\n    toolbarActions.current={openBackup,openRestore,toolbarImport,toolbarExport};\n    useEffect(()=>{if(!opened)return;return registerToolbarDatabase(connectionId,schema.name,{backup:()=>toolbarActions.current.openBackup(connectionId,schema.name),restore:()=>toolbarActions.current.openRestore(connectionId,schema.name),refresh:()=>setRevision(v=>v+1),importTable:t=>toolbarActions.current.toolbarImport(connectionId,schema.name,t),exportTable:t=>toolbarActions.current.toolbarExport(connectionId,schema.name,t)});},[opened,connectionId,schema.name]);\n    const openDatabase = () =>');
 e=replace(e,'const open=()=>openObject({connectionId,database:schema,objectKind:kind,name});','const selectTarget=()=>selectToolbarTarget({connectionId,schema,...(kind==="Tables"?{table:name}:{})});\n    const open=()=>{selectTarget();openObject({connectionId,database:schema,objectKind:kind,name});};');
 e=replace(e,'title={name} onDoubleClick={open} onContextMenu={menu.show}','title={name} onClick={selectTarget} onDoubleClick={open} onContextMenu={event=>{selectTarget();menu.show(event);}}');
 if(!e.includes('const openBackup=')||!e.includes('const openRestore='))throw Error('Backup/Restore context missing. No changes made.');
}
if(!m.includes('useToolbarHandlers')){
 m="import {useToolbarHandlers} from '../features/explorer/toolbar-target';\n"+m;
 m=replace(m,'const handlers: CommandHandlers = {','const toolbarHandlers=useToolbarHandlers(id=>session.sessions[id]?.state===\'connected\',sidebarVisible);\n  const handlers: CommandHandlers = {\n    ...toolbarHandlers,');
}
for(const [i,s] of [e,m].entries()){const p=path.join(root,files[i]);const old=fs.readFileSync(p,'utf8');if(old!==s){if(!fs.existsSync(p+'.phase1073.bak'))fs.writeFileSync(p+'.phase1073.bak',old);fs.writeFileSync(p,s);}}
console.log('Global toolbar integration applied.');
