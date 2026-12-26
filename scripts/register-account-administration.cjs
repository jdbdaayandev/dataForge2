const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const lib = path.join(root,'src-tauri/src/lib.rs');
const mysql = path.join(root,'src-tauri/src/database/mysql.rs');
let l=fs.readFileSync(lib,'utf8'), m=fs.readFileSync(mysql,'utf8');
for (const command of ['account_administration::database_create_account','account_administration::database_change_account_password','account_administration::database_modify_account','account_administration::database_account_privileges','account_administration::database_change_global_privilege','account_administration::database_change_schema_privilege','account_administration::database_change_table_privilege','account_administration::database_change_column_privilege']) {
if(!l.includes('mod account_administration;')) l='mod account_administration;\n'+l;
if(!l.includes(command)) {
 const anchor='tauri::generate_handler![';
 if(l.split(anchor).length!==2) throw Error('Cannot locate unique command registry; no changes written.');
 l=l.replace(anchor,anchor+command+', ');
}
}
if(!m.includes('options.disable_statement_logging()')) {
 const anchor='Ok(options)';
 if(m.split(anchor).length!==2) throw Error('Cannot locate connection options; no changes written.');
 m='use sqlx::ConnectOptions;\n'+m.replace(anchor,'Ok(options.disable_statement_logging())');
}
fs.writeFileSync(mysql,m);fs.writeFileSync(lib,l);
console.log('Account command registered; SQLx statement logging disabled for new connections. Restart the app.');
