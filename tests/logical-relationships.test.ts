import {describe,it,expect} from 'vitest';
import {suggestRelationships,withLogicalReferences} from '../src/features/generator/logical-relationships';
import type {Metadata} from '../src/features/generator/table-mapping';
const meta:Metadata={tables:[['users'],['lib_regions']],columns:[['users','region_id','int','int(11)','NO','MUL','',null],['lib_regions','id','int','int(11)','NO','PRI','',null]],keys:[]};
describe('logical relationships',()=>{
 it('suggests matching primary key without changing metadata',()=>{const refs=suggestRelationships(meta,'users','demo');expect(refs).toHaveLength(1);expect(refs[0].table).toBe('lib_regions');expect(withLogicalReferences(meta,'users',refs).keys).toHaveLength(1);expect(meta.keys).toHaveLength(0);});
 it('does not suggest an existing physical key',()=>{expect(suggestRelationships({...meta,keys:[['users','fk','region_id','demo','lib_regions','id']]},'users','demo')).toEqual([]);});
 it('rejects incompatible signedness',()=>{const columns=meta.columns.map(r=>[...r]);columns[1][3]='int unsigned';expect(suggestRelationships({...meta,columns},'users','demo')).toEqual([]);});
});
