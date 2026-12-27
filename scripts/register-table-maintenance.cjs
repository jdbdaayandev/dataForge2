const fs = require('node:fs');
const path = require('node:path');
const file = path.resolve(__dirname, '../src-tauri/src/lib.rs');
let source = fs.readFileSync(file, 'utf8');
const anchor = 'tauri::generate_handler![';
if (source.split(anchor).length !== 2) throw Error('Cannot locate unique command registry. No changes written.');
if (!source.includes('mod table_maintenance;')) source = 'mod table_maintenance;\n' + source;
for (const command of ['table_maintenance::database_maintenance_tables','table_maintenance::database_maintenance_run']) {
 if (!source.includes(command)) source = source.replace(anchor, anchor + '\n        ' + command + ',');
}
fs.writeFileSync(file, source);
console.log('Table maintenance command registered.');
