import { invoke } from '@tauri-apps/api/core';

export interface BackupObject {
  name: string;
  kind: string;
  engine: string | null;
  estimatedRows: string | null;
}
export interface BackupInventory {
  database: string;
  objects: BackupObject[];
  executable: false;
}
export interface BackupPlan {
  connectionId: string;
  database: string;
  tables: string[];
  includeStructure: boolean;
  includeData: boolean;
  destination: string;
}
export function loadBackupInventory(connectionId: string, database: string): Promise<BackupInventory> {
  return invoke('database_backup_inventory', { input: { connectionId, database } });
}
export interface StructureProgress { jobId:string; completed:number; total:number; current:string; rows:string }
export interface StructureResult { tables:number; bytes:string; destination:string; rows:string }
export function backupStructure(input: {connectionId:string;database:string;tables:string[];destination:string;jobId:string;includeStructure:boolean;includeData:boolean;includeObjects:boolean;compressed:boolean}): Promise<StructureResult> {
  return invoke('database_structure_backup', {input});
}

export function pickBackupDestination(compressed:boolean):Promise<string|null>{return invoke("database_backup_pick_destination",{compressed});}
