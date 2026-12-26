const fs = require('node:fs');
const path = require('node:path');
const file = path.resolve(__dirname, '../src-tauri/src/lib.rs');
let source = fs.readFileSync(file, 'utf8');
const anchor = 'tauri::generate_handler![';
if (source.split(anchor).length !== 2) throw Error('Cannot locate unique command registry. No changes written.');
if (!source.includes('mod process_administration;')) source = 'mod process_administration;\n' + source;
for (const command of ['process_administration::database_process_snapshot', 'process_administration::database_process_kill']) {
 if (!source.includes(command)) source = source.replace(anchor, anchor + '\n        ' + command + ',');
}
fs.writeFileSync(file, source);
console.log('Process monitor command registered.');
