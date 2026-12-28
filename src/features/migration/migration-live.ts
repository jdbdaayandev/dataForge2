import { invoke } from '@tauri-apps/api/core';
import { validateEndpoints, type MigrationEndpoint } from './migration-plan';
export interface LiveMigrationRequest {source:MigrationEndpoint;target:MigrationEndpoint;sourceTable:string;targetTable:string;columns:string[];batchSize:number;confirmation:string}
export interface LiveMigrationOutcome {status:'completed'|'failed';confirmedRows:number;uncertainCommit:boolean}
export async function runLiveMigration(request:LiveMigrationRequest):Promise<LiveMigrationOutcome>{
 validateEndpoints(request.source,request.target);
 if(request.source.database.toLowerCase()===request.target.database.toLowerCase())throw Error('Distinct database names required.');
 return invoke<LiveMigrationOutcome>('database_migration_live',{request});
}
