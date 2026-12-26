import { publishDatabaseChange } from '../explorer/metadata-events';
import { invoke } from '@tauri-apps/api/core';
export interface RestoreSource {path:string;bytes:string;compressed:boolean}
export const pickRestoreSource=()=>invoke<string|null>('restore_pick');
export const inspectRestoreSource=(path:string)=>invoke<RestoreSource>('restore_inspect',{path});
export interface RestoreProgress {jobId:string;statements:number}
export const executeRestore=(input:{connectionId:string;database:string;path:string;jobId:string})=>invoke<number>('restore_execute',{input}).finally(()=>publishDatabaseChange(input.connectionId,'databases'));
