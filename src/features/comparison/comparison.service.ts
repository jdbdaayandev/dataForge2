import { publishDatabaseChange } from '../explorer/metadata-events';
import { invoke } from '@tauri-apps/api/core';
export interface ComparisonEndpoint { connectionId: string; database: string }
export interface ComparisonInput { source: ComparisonEndpoint; target: ComparisonEndpoint }
export interface ComparisonInventory extends ComparisonInput {
  sourceOnly: string[];
  targetOnly: string[];
  common: string[];
  executable: false;
}
export function loadComparisonInventory(input: ComparisonInput): Promise<ComparisonInventory> {
  return invoke<ComparisonInventory>('comparison_inventory', { input });
}

export interface DefinitionDifference { table:string; status:'Identical'|'Different'|'Source only'|'Target only'; sourceDdl:string|null; targetDdl:string|null }
export interface StructureResult { differences:DefinitionDifference[]; executable:false }
export function loadStructureComparison(input:ComparisonInput):Promise<StructureResult>{return invoke('comparison_structure',{input});}
export interface MetadataDifference {category:string;key:string;source:string|null;target:string|null;status:DefinitionDifference['status']}
export function loadComparisonDetails(input:ComparisonInput & {table:string}):Promise<MetadataDifference[]>{return invoke('comparison_details',{input});}
export function executeStructureCreate(input:ComparisonInput & {selected:{table:string;sourceDdl:string;sql:string}[]}):Promise<{created:string[];error:string|null}>{return invoke<{created:string[];error:string|null}>('comparison_sync_create',{input}).finally(()=>publishDatabaseChange(input.target.connectionId,'objects'));}
