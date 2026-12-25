const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const lib = path.join(root, 'src-tauri/src/lib.rs');
const mod = path.join(root, 'src-tauri/src/database/mod.rs');
const a = fs.readFileSync(lib, 'utf8');
const b = fs.readFileSync(mod, 'utf8');
const pattern = /tauri::generate_handler!\s*\[([^\]]*)\]/g;
if ([...a.matchAll(pattern)].length !== 1) throw Error('Expected exactly one command list; no changes made.');
const command = 'database::database_structure_backup';
const next = a.replace(pattern, (_, entries) => {
    const list = entries.split(',').map(s => s.trim()).filter(Boolean);
    if (!list.includes(command)) list.push(command);
    return `tauri::generate_handler![${list.join(', ')}]`;
});
let nextMod = b;
if (!/^\s*mod structure_backup\s*;/m.test(b)) nextMod += '\nmod structure_backup;\n';
if (!/^\s*pub use structure_backup::database_structure_backup\s*;/m.test(b)) nextMod += 'pub use structure_backup::database_structure_backup;\n';
// Keep the command wrapper in database to avoid macro visibility issues.
nextMod = nextMod.replace('pub use structure_backup::database_structure_backup;', '');
if (!/fn database_structure_backup\s*\(/.test(nextMod)) nextMod += '\n#[tauri::command]\npub async fn database_structure_backup(app: tauri::AppHandle, input: structure_backup::StructureInput) -> Result<structure_backup::StructureResult, String> {\n    structure_backup::run(app,input).await\n}\n';
for (const [file, old, updated] of [[lib,a,next],[mod,b,nextMod]]) {
    if (old === updated) continue;
    if (!fs.existsSync(file+'.phase103.bak')) fs.writeFileSync(file+'.phase103.bak',old);
    fs.writeFileSync(file,updated);
}
console.log('Structure backup command registered.');
