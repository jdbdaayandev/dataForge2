import { invoke } from '@tauri-apps/api/core';
export const workspaceFolder=(kind:string)=>invoke<string>('workspace_folder',{kind});
export const exportFolder=(format:string)=>workspaceFolder('Exports/'+(({csv:'CSV',xlsx:'Excel',json:'JSON',sql:'SQL'} as Record<string,string>)[format]??'SQL'));
export async function backupPath(schema:string,compressed:boolean){const folder=await workspaceFolder('Backups');const stamp=new Date().toISOString().replace(/[-:]/g,'').replace('T','_').replace(/\..*/,'');return `${folder}\\db-${schema.replace(/[^a-zA-Z0-9_-]/g,'_')}_${stamp}.sql${compressed?'.gz':''}`;}
