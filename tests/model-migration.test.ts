import {describe,it,expect} from 'vitest';
import {planMigration} from '../src/features/modeling/model-migration';
import type {ModelTable} from '../src/features/modeling/model-schema';
import type {Metadata} from '../src/features/modeling/model-reverse';
const data:ModelTable={name:'users',engine:'InnoDB',comment:'',columns:[{id:'id',name:'id',type:'INT',length:'',primary:true,nullable:false,autoIncrement:true,defaultValue:'',comment:''},{id:'n',name:'name',type:'VARCHAR',length:'80',primary:false,nullable:true,autoIncrement:false,defaultValue:'',comment:''}]};
const metadata=():Metadata=>({tables:[['users','InnoDB','']],columns:[['users','id','int','int(11)','NO','PRI','auto_increment',null,'']],keys:[],indexes:[['users','PRIMARY','0','id','1',null,'BTREE','A']]});
describe('additive migration',()=>{
 it('adds nullable columns',()=>expect(planMigration([{id:'u',data}],[],metadata(),'app').sql).toContain('ADD COLUMN `name` VARCHAR(80) NULL'));
 it('does not drop extra columns',()=>{const m=metadata();m.columns.push(['users','legacy','int','int','YES','', '',null,'']);expect(planMigration([{id:'u',data}],[],m,'app').sql).not.toMatch(/ALTER TABLE.*DROP/);});
 it('defers required columns',()=>{const t={...data,columns:data.columns.map(c=>({...c,nullable:false}))};expect(planMigration([{id:'u',data:t}],[],metadata(),'app').warnings.join(' ')).toContain('requires key or existing-row validation');});
 it('rejects invalid schema',()=>expect(()=>planMigration([{id:'u',data}],[],metadata(),'bad;')).toThrow());
});
