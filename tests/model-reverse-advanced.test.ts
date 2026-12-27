import {describe,it,expect} from 'vitest';
import {importModel,type Metadata} from '../src/features/modeling/model-reverse';
const fixture=():Metadata=>({tables:[['parent','InnoDB',''],['child','InnoDB','']],columns:['parent','child'].flatMap(t=>[[''+t,'id','bigint','bigint(20) unsigned','NO','PRI','','', ''],[t,'tenant','int','int(11)','NO','PRI','','',''],[t,'updated','timestamp','timestamp(3)','YES','','on update CURRENT_TIMESTAMP(3)','CURRENT_TIMESTAMP(3)','']]),indexes:['parent','child'].flatMap(t=>[[t,'PRIMARY','0','id','1',null,'BTREE','A'],[t,'PRIMARY','0','tenant','2',null,'BTREE','A'],[t,'idx_updated','1','updated','1',null,'BTREE','A']]),keys:[['child','fk_parent','id','app','parent','id','RESTRICT','CASCADE'],['child','fk_parent','tenant','app','parent','tenant','RESTRICT','CASCADE']]});
describe('advanced reverse engineering',()=>{
 it('imports attributes, indexes and composite keys',()=>{const r=importModel('app',fixture());expect(r.nodes).toHaveLength(2);expect(r.nodes[0].data.columns[0].unsigned).toBe(true);expect(r.nodes[0].data.columns[2].onUpdateCurrentTimestamp).toBe(true);expect(r.nodes[0].data.columns[2].length).toBe('3');expect(r.nodes[0].data.indexes).toHaveLength(1);expect(r.edges[0].data?.pairs).toHaveLength(2);});
 it('warns about prefix indexes',()=>{const m=fixture();m.indexes![2][5]='4';expect(importModel('app',m).warnings.some(w=>w.includes('Skipped index'))).toBe(true);});
 it('does not silently reorder primary keys',()=>{const m=fixture();m.indexes![0][4]='2';m.indexes![1][4]='1';expect(importModel('app',m).nodes).toHaveLength(1);});
});
