const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root,p),'utf8');
const registry = read('src/commands/registry.ts');
if (!registry.includes('database.compare') || !read('src/features/explorer/toolbar-target.ts').includes('database.compare')) throw Error('Install Phase 11.3 first.');
const menuPath='src/layouts/MenuBar.tsx', toolbarPath='src/layouts/Toolbar.tsx';
const menu=read(menuPath), toolbar=read(toolbarPath);
let nextMenu=menu, nextToolbar=toolbar;
if (!menu.includes('database.compare')) {
  const anchor=/\{item\(["']database\.restore["']\)\}/g;
  if ([...menu.matchAll(anchor)].length!==1) throw Error('Cannot locate unique Database Restore menu item. No files changed.');
  nextMenu=menu.replace(anchor, m=>m+'<Separator className="my-1"/>{item("database.compare")}');
}
if (toolbar.includes('database.compare')) {
  const action=/,\s*\{\s*icon:\s*GitCompare,\s*label:\s*["']Compare["'],\s*id:\s*["']database\.compare["']\s+as\s+CommandId\s*\}/g;
  if ([...toolbar.matchAll(action)].length!==1) throw Error('Cannot locate Compare toolbar action. No files changed.');
  nextToolbar=toolbar.replace(action,'');
  if ((nextToolbar.match(/\bGitCompare\b/g)||[]).length===1) nextToolbar=nextToolbar.replace(/\bGitCompare\s*,\s*/,'');
}
if(nextToolbar.includes('database.compare')) throw Error('Compare toolbar action remains. No files changed.');
const explorerPath='src/features/explorer/Explorer.tsx';
const explorer=read(explorerPath);
const contextButton=/<button\b[^\n]*?openComparison\(connectionId,schema\.name\)[^\n]*?Structure Comparison<\/button>/g;
const matches=[...explorer.matchAll(contextButton)];
if(matches.length>1) throw Error('Multiple comparison context buttons. No files changed.');
const nextExplorer=explorer.replace(contextButton,'');
if(nextExplorer.includes('>Structure Comparison</button>')) throw Error('Unexpected comparison context button. No files changed.');
if(!nextExplorer.includes('compare:()=>toolbarActions.current.openComparison')) throw Error('Missing comparison command handler. Install Phase 11.3 first.');
for(const [p,old,next] of [[menuPath,menu,nextMenu],[toolbarPath,toolbar,nextToolbar],[explorerPath,explorer,nextExplorer]]) {
 if(old===next) continue;
 const f=path.join(root,p); if(!fs.existsSync(f+'.phase1132.bak')) fs.writeFileSync(f+'.phase1132.bak',old); fs.writeFileSync(f,next);
}
console.log('Structure Comparison is now exclusive to the Database menu.');
