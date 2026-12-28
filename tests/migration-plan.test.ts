import {describe,it,expect} from 'vitest';
import {createMigrationPlan,validateEndpoints,type MigrationInventory} from '../src/features/migration/migration-plan';
const source={connectionId:'a',database:'db'},target={connectionId:'b',database:'db'};
const inventory:MigrationInventory={source,target,sourceOnly:['new'],common:['existing'],targetOnly:['other'],executable:false};
describe('migration foundation',()=>{
 it('creates immutable read-only plan',()=>{const p=createMigrationPlan(inventory,source,target,'both',['new','existing']);expect(p.executable).toBe(false);expect(Object.isFrozen(p.tables)).toBe(true);});
 it('rejects identical endpoints',()=>expect(()=>validateEndpoints(source,source)).toThrow());
 it('rejects stale inventory',()=>expect(()=>createMigrationPlan(inventory,target,source,'both',['new'])).toThrow());
 it('rejects missing target tables in data mode',()=>expect(()=>createMigrationPlan(inventory,source,target,'data',['new'])).toThrow());
 it('rejects target-only tables',()=>expect(()=>createMigrationPlan(inventory,source,target,'both',['other'])).toThrow());
 it('rejects duplicate or empty selection',()=>{for(const tables of [[],['new','new']])expect(()=>createMigrationPlan(inventory,source,target,'both',tables)).toThrow();});
});
