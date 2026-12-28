import {describe,it,expect} from 'vitest';
import {createAdvancedTransferPlan,serializeAdvancedTransferPlan,parseAdvancedTransferPlan,type AdvancedTransferPlan} from '../src/features/transfer/advanced-transfer-plan';
const base:AdvancedTransferPlan={version:1,direction:'export',format:'csv',connectionId:'local',database:'demo',table:'users',columns:['id','name'],batchSize:500,errorPolicy:'stop'};
describe('advanced transfer plan',()=>{
 it('round trips configuration',()=>expect(parseAdvancedTransferPlan(serializeAdvancedTransferPlan(base))).toEqual(base));
 it('excludes extra credentials',()=>{const input={...base,password:'secret'};expect(serializeAdvancedTransferPlan(input)).not.toContain('secret');});
 it('rejects duplicate columns',()=>expect(()=>createAdvancedTransferPlan({...base,columns:['ID','id']})).toThrow());
 it('rejects SQL imports',()=>expect(()=>createAdvancedTransferPlan({...base,direction:'import',format:'sql'})).toThrow());
 it('rejects oversized batches',()=>expect(()=>createAdvancedTransferPlan({...base,batchSize:1001})).toThrow());
 it('copies and freezes columns',()=>{const columns=['id'];const plan=createAdvancedTransferPlan({...base,columns});columns.push('name');expect(plan.columns).toEqual(['id']);expect(Object.isFrozen(plan.columns)).toBe(true);});
});
