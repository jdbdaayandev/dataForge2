export interface MigrationEndpoint { connectionId: string; database: string }
export interface MigrationInventory { source: MigrationEndpoint; target: MigrationEndpoint; sourceOnly: string[]; targetOnly: string[]; common: string[]; executable: false }
export type MigrationMode = 'structure' | 'data' | 'both';
export interface MigrationPlan { readonly source: Readonly<MigrationEndpoint>; readonly target: Readonly<MigrationEndpoint>; readonly mode: MigrationMode; readonly tables: readonly string[]; readonly executable: false }
export function endpointKey(e: MigrationEndpoint): string { return JSON.stringify([e.connectionId,e.database]); }
function validName(s: string): boolean { return typeof s === 'string' && s.trim().length > 0 && !/[\u0000-\u001f\u007f]/.test(s); }
export function validateEndpoints(source: MigrationEndpoint,target: MigrationEndpoint): void {
 for(const e of [source,target]) if(!e || !validName(e.connectionId) || !validName(e.database)) throw Error('Select valid source and target databases.');
 if(endpointKey(source)===endpointKey(target)) throw Error('Source and target must differ.');
}
export function createMigrationPlan(inventory: MigrationInventory, source: MigrationEndpoint, target: MigrationEndpoint, mode: MigrationMode, tables: readonly string[]): MigrationPlan {
 validateEndpoints(source,target);
 if(!inventory || inventory.executable!==false || endpointKey(inventory.source)!==endpointKey(source) || endpointKey(inventory.target)!==endpointKey(target)) throw Error('Refresh inventory for the selected databases.');
 if(!['structure','data','both'].includes(mode)) throw Error('Invalid migration mode.');
 const available=new Set(mode==='data'?inventory.common:[...inventory.sourceOnly,...inventory.common]);
 if(!tables.length || new Set(tables).size!==tables.length || tables.some(t=>!validName(t)||!available.has(t))) throw Error('Select distinct eligible source tables.');
 return Object.freeze({source:Object.freeze({...source}),target:Object.freeze({...target}),mode,tables:Object.freeze([...tables]),executable:false});
}
