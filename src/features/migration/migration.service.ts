import { loadComparisonInventory } from '../comparison/comparison.service';
import { validateEndpoints, endpointKey, type MigrationEndpoint, type MigrationInventory } from './migration-plan';
export async function loadMigrationInventory(source: MigrationEndpoint,target: MigrationEndpoint): Promise<MigrationInventory> {
 validateEndpoints(source,target);
 const result=await loadComparisonInventory({source,target});
 if(result.executable!==false || endpointKey(result.source)!==endpointKey(source) || endpointKey(result.target)!==endpointKey(target)) throw Error('Unexpected inventory response. Refresh and try again.');
 return result;
}

import {loadStructureComparison} from '../comparison/comparison.service';
import {analyzeCompatibility} from './migration-compatibility';
import type {MigrationPlan} from './migration-plan';
export async function loadMigrationCompatibility(plan:MigrationPlan){
 validateEndpoints(plan.source,plan.target);
 const result=await loadStructureComparison({source:plan.source,target:plan.target});
 if(result.executable!==false)throw Error('Unexpected comparison response.');
 return analyzeCompatibility(plan,result.differences);
}

import {loadTableMetadata} from '../table-data/table-data.service';
export function loadMappingColumns(endpoint:MigrationEndpoint, name:string, active:()=>boolean){
 return loadTableMetadata({...endpoint,name,objectKind:'Tables',kind:'object',id:JSON.stringify([endpoint,name]),title:name},crypto.randomUUID(),active);
}

import {planStructure} from './migration-structure';
export async function loadStructurePlan(plan:MigrationPlan){
 validateEndpoints(plan.source,plan.target);
 const result=await loadStructureComparison({source:plan.source,target:plan.target});
 if(result.executable!==false)throw Error('Unexpected comparison response.');
 return planStructure(plan,result.differences);
}
