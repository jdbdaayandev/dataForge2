const fs=require('node:fs');const path=require('node:path');const root=path.resolve(__dirname,'..','src-tauri/src');
const lib=path.join(root,'lib.rs'),mod=path.join(root,'database/mod.rs');
let a=fs.readFileSync(lib,'utf8'),b=fs.readFileSync(mod,'utf8');const pattern=/tauri::generate_handler!\s*\[([^\]]*)\]/g;
if([...a.matchAll(pattern)].length!==1)throw Error('Expected one command list');
a=a.replace(pattern,(_,s)=>{const list=s.split(',').map(x=>x.trim()).filter(Boolean);if(!list.includes('database::database_export_open_folder'))list.push('database::database_export_open_folder');return `tauri::generate_handler![${list.join(', ')}]`;});
if(!/fn database_export_open_folder\s*\(/.test(b))b+=String.raw`
#[tauri::command]
pub fn database_export_open_folder(destination: String) -> Result<(), String> {
    let folder = std::path::Path::new(&destination);
    if !folder.is_absolute() || !folder.is_dir() { return Err("Destination folder is unavailable".into()); }
    let folder = std::fs::canonicalize(folder).map_err(|e| e.to_string())?;
    #[cfg(target_os = "windows")]
    let mut command = std::process::Command::new("explorer.exe");
    #[cfg(target_os = "macos")]
    let mut command = std::process::Command::new("open");
    #[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
    let mut command = std::process::Command::new("xdg-open");
    command.arg(folder).spawn().map_err(|e| e.to_string())?;
    Ok(())
}
`;
for(const [p,s] of [[lib,a],[mod,b]]){if(!fs.existsSync(p+'.phase951.bak'))fs.copyFileSync(p,p+'.phase951.bak');fs.writeFileSync(p,s);}console.log('Export completion registered');
