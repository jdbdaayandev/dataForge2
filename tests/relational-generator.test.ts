import {describe,it,expect} from 'vitest';
import {childRows,relationalBatches,validateRelation,type RelationPlan} from '../src/features/generator/relational';
const plan:RelationPlan={parent:{table:'users',rows:3,seed:42,fields:[{name:'id',kind:'sequence'}]},parentKey:'id',child:{table:'orders',rows:100,seed:43,fields:[{name:'id',kind:'sequence'}]},foreignKey:'user_id'};
describe('relational generation',()=>{
 it('references only generated parents',()=>expect([...childRows(plan)].every(r=>Number(r[1])>=1&&Number(r[1])<=3)).toBe(true));
 it('is deterministic',()=>expect([...childRows(plan)]).toEqual([...childRows(plan)]));
 it('exports parent first',()=>expect([...relationalBatches(plan)].map(s=>s.split(' ')[2])).toEqual(['`users`','`orders`']));
 it('rejects duplicate child key',()=>expect(()=>validateRelation({...plan,foreignKey:'ID'})).toThrow());
 it('rejects nullable parent key',()=>expect(()=>validateRelation({...plan,parent:{...plan.parent,fields:[{name:'id',kind:'sequence',rules:{nullPercent:'1'}}]}})).toThrow());
});
