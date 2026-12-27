import {describe,it,expect} from 'vitest';
import {validateReferencePlan,validatedRows} from '../src/features/generator/reference-validation';
import type {Config} from '../src/features/generator/generator';
const c:Config={table:'users',rows:1,seed:42,fields:[{name:'region',kind:'integer'},{name:'province',kind:'integer'}]};
const refs=['region','province'].map(column=>({name:column,column,schema:'demo',table:column,key:'id'}));
const edge={child:'province',parent:'region',column:'region_id',logical:true};
describe('reference integrity',()=>{
 it('accepts valid plan',()=>expect(()=>validateReferencePlan(c,refs,[edge])).not.toThrow());
 it('rejects cycles',()=>expect(()=>validateReferencePlan(c,refs,[edge,{...edge,child:'region',parent:'province'}])).toThrow('Circular'));
 it('rejects missing fields',()=>expect(()=>validateReferencePlan({...c,fields:[]},refs,[])).toThrow('Missing'));
 it('rejects mixed tuples',()=>expect(()=>[...validatedRows([['3','22']],[{indices:[0,1],values:[['3','11'],['6','22']]}])]).toThrow('integrity'));
 it('preserves bigint strings',()=>expect([...validatedRows([['9007199254740993']],[{indices:[0],values:[['9007199254740993']]}])]).toEqual([['9007199254740993']]));
});
