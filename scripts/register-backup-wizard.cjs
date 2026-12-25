const fs=require('node:fs');
const path='src/features/explorer/Explorer.tsx';
let s=fs.readFileSync(path,'utf8');
if(s.includes('BackupContext')){console.log('Backup Wizard already registered');process.exit(0);}
function replace(a,b){if(s.split(a).length!==2)throw Error('Explorer source differs: '+a);s=s.replace(a,b);}
replace('const ImportContext =','const BackupContext = createContext<(connectionId:string,schema:string)=>void>(()=>{});\nconst ImportContext =');
replace(' const [importTarget,',' const [backupTarget,setBackupTarget]=useState<{connectionId:string;schema:string}|null>(null);\n const [importTarget,');
replace('return <ImportContext.Provider','return <BackupContext.Provider value={(connectionId,schema)=>setBackupTarget({connectionId,schema})}><ImportContext.Provider');
replace('</ImportContext.Provider>;','</ImportContext.Provider>{backupTarget&&<BackupWizard {...backupTarget} onClose={()=>setBackupTarget(null)}/>}</BackupContext.Provider>;');
const anchor='function SchemaNode(';
const pos=s.indexOf(anchor);if(pos<0)throw Error('SchemaNode missing');
const target='const [expanded, setExpanded] = useState(false);';const i=s.indexOf(target,pos);if(i<0)throw Error('SchemaNode state missing');s=s.slice(0,i)+'const openBackup=useContext(BackupContext);\n    '+s.slice(i);
replace('<button className="df-explorer-context-item" disabled={opened} onClick={openDatabase}>','<button className="df-explorer-context-item" onClick={()=>{setMenu(null);openBackup(connectionId,schema.name);}}><Database size={14}/>Backup Wizard</button>\n                <button className="df-explorer-context-item" disabled={opened} onClick={openDatabase}>');
s="import BackupWizard from '../backup/BackupWizard';\n"+s;
fs.copyFileSync(path,path+'.phase102.bak');fs.writeFileSync(path,s);console.log('Backup Wizard registered');
