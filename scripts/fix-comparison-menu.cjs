const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const files=['src/features/explorer/Explorer.tsx','src/features/explorer/toolbar-target.ts'];
const [oldE,oldT]=files.map(p=>fs.readFileSync(path.join(root,p),'utf8'));
let e=oldE,t=oldT;
function replace(s,a,b){if(s.split(a).length!==2)throw Error('Expected unique anchor: '+a);return s.replace(a,b);}
if(!e.includes('compare:()=>toolbarActions.current.openComparison')){
 if(!e.includes('const ComparisonContext'))throw Error('Comparison dialog provider missing; install Phase 11.2 first.');
 if(!e.includes('const openComparison=useContext(ComparisonContext);'))e=replace(e,'const openRestore=useContext(RestoreContext);','const openComparison=useContext(ComparisonContext);\n    const openRestore=useContext(RestoreContext);');
 e=replace(e,'useRef({openBackup,openRestore,toolbarImport,toolbarExport})','useRef({openComparison,openBackup,openRestore,toolbarImport,toolbarExport})');
 e=replace(e,'toolbarActions.current={openBackup,openRestore,toolbarImport,toolbarExport}','toolbarActions.current={openComparison,openBackup,openRestore,toolbarImport,toolbarExport}');
 e=replace(e,'schema.name,{backup:()=>toolbarActions','schema.name,{compare:()=>toolbarActions.current.openComparison(connectionId,schema.name),backup:()=>toolbarActions');
}
if(!t.includes("'database.compare'")){
 t=replace(t,'type Action = ','type Action = \'database.compare\'|');
 t=replace(t,'type Entry = {','type Entry = {compare:()=>void;');
}
if(!t.includes('compare:()=>void'))throw Error('Comparison registry entry missing.');
if(!t.includes('const comparisonHandlers')){
 const anchor='const t=target;if(!visible||!t||!connected(t.connectionId)||!entries.has(key(t.connectionId,t.schema)))return {};';
 t=replace(t,anchor,`const t=target;
 const available=[...entries.keys()].filter(k=>connected((JSON.parse(k) as [string,string])[0]));
 const preferred=t?key(t.connectionId,t.schema):null;
 const chosen=preferred&&available.includes(preferred)?preferred:available[0];
 const comparisonHandlers:Partial<Record<Action,()=>void>>=chosen?{'database.compare':()=>{const c=(JSON.parse(chosen) as [string,string])[0];if(connected(c))entries.get(chosen)?.compare();}}:{};
 if(!visible||!t||!connected(t.connectionId)||!entries.has(key(t.connectionId,t.schema)))return comparisonHandlers;`);
 t=t.replace("case 'database.compare':e.compare();break;",'');
 t=t.replace("return {'database.compare':run('database.compare'),","return {");
 t=replace(t,"return {'database.backup':","return {...comparisonHandlers,'database.backup':");
}
for(const [i,s] of [e,t].entries()){const f=path.join(root,files[i]),old=[oldE,oldT][i];if(s!==old){if(!fs.existsSync(f+'.menu-fix.bak'))fs.writeFileSync(f+'.menu-fix.bak',old);fs.writeFileSync(f,s);}}
console.log('Comparison menu handler repaired; no context menu added.');
