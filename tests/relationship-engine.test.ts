import {describe,it,expect} from 'vitest';
import {compileRelationshipPlan} from '../src/features/anonymization/relationship-engine';
const col={name:'id',nullable:true,protected:false,maxCharacters:64};
const tables=['employee','payroll','attendance'].map(id=>({id,columns:[col]}));
const ref=(table:string)=>({table,column:'id'});
const links=[{parent:ref('employee'),child:ref('payroll')},{parent:ref('payroll'),child:ref('attendance')}];
const key=new Uint8Array(32).fill(7);
describe('relationship plan',()=>{
 it('propagates across transitive links',async()=>{const p=await compileRelationshipPlan(tables,links,[ref('employee')],key);expect(p.affectedColumns).toBe(3);expect(await p.transform('employee',['A'])).toEqual(await p.transform('attendance',['A']));});
 it('preserves null',async()=>{const p=await compileRelationshipPlan(tables,links,[ref('employee')],key);expect(await p.transform('payroll',[null])).toEqual([null]);});
 it('rejects unknown references',async()=>{await expect(compileRelationshipPlan(tables,links,[ref('missing')],key)).rejects.toThrow();});
 it('rejects protected related columns',async()=>{await expect(compileRelationshipPlan([tables[0],{id:'payroll',columns:[{...col,protected:true}]},tables[2]],links,[ref('employee')],key)).rejects.toThrow();});
});
