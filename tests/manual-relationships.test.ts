import {describe,it,expect} from 'vitest';
import {manualCandidates} from '../src/features/generator/manual-relationships';
import type {Metadata} from '../src/features/generator/table-mapping';
const meta:Metadata={tables:[['users'],['areas'],['other']],columns:[['users','location_code','int','int(11)','NO','','',null],['areas','code','int','int(11)','NO','PRI','',null],['other','id','int','int unsigned','NO','PRI','',null]],keys:[]};
describe('manual relationships',()=>{it('allows nonmatching names but excludes unsigned mismatch',()=>expect(manualCandidates(meta,'users','demo').map(r=>r.table)).toEqual(['areas']));it('preserves physical mappings',()=>expect(manualCandidates({...meta,keys:[['users','fk','location_code','demo','areas','code']]},'users','demo')).toEqual([]));it('rejects composite target keys',()=>expect(manualCandidates({...meta,columns:[...meta.columns,['areas','second','int','int','NO','PRI','',null]]},'users','demo')).toEqual([]));});
