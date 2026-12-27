import {describe,it,expect} from 'vitest';
import {references,loadReferences} from '../src/features/generator/foreign-keys';
import {mapTable} from '../src/features/generator/table-mapping';
const meta={tables:[],columns:[['users','department_id','int','int(11)','NO','MUL','','null']],keys:[['users','fk_dept','department_id','test','departments','id']]};
const config={table:'users',schema:'test',rows:3,seed:42,fields:mapTable(meta,'users').fields};
describe('foreign keys',()=>{
 it('maps indexed foreign keys',()=>expect(config.fields[0].name).toBe('department_id'));
 it('samples existing IDs without numeric precision loss',async()=>{const apply=await loadReferences(meta,config,async()=>({rows:[[{kind:'text',value:'9007199254740993'}]]}));expect([...apply([[1],[2]])]).toEqual([['9007199254740993'],['9007199254740993']]);});
 it('blocks empty references',async()=>{await expect(loadReferences(meta,config,async()=>({rows:[]}))).rejects.toThrow('Empty reference');});
 it('blocks composite references',()=>expect(()=>references({...meta,keys:[...meta.keys,['users','fk_dept','other_id','test','departments','other']]},'users')).toThrow('Composite'));
});
