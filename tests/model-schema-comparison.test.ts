import {describe,it,expect} from 'vitest';
import {compareModel} from '../src/features/modeling/model-sync';
import type {ModelTable} from '../src/features/modeling/model-schema';
import type {Metadata} from '../src/features/modeling/model-reverse';
const data:ModelTable={name:'users',engine:'InnoDB',comment:'',columns:[{id:'id',name:'id',type:'INT',length:'',primary:true,nullable:false,autoIncrement:true,defaultValue:'',comment:'',unsigned:true}]};
const metadata=():Metadata=>({tables:[['users','InnoDB','']],columns:[['users','id','int','int(11) unsigned','NO','PRI','auto_increment',null,'']],keys:[],indexes:[['users','PRIMARY','0','id','1',null,'BTREE','A']]});
describe('schema comparison',()=>{
 it('matches integer display width and unsigned',()=>expect(compareModel([{id:'u',data}],[],metadata(),'app').lines).toEqual([]));
 it('detects unsigned mismatch',()=>{const m=metadata();m.columns[0][3]='int';expect(compareModel([{id:'u',data}],[],m,'app').lines).toContain('Review column definition: users.id');});
 it('detects missing primary index',()=>{const m=metadata();m.indexes=[];expect(compareModel([{id:'u',data}],[],m,'app').lines).toContain('Missing index: users.PRIMARY');});
 it('preserves extra tables',()=>{const m=metadata();m.tables.push(['extra','InnoDB','']);expect(compareModel([{id:'u',data}],[],m,'app').sql).toBe('');});
 it('qualifies missing table SQL',()=>{const m:Metadata={tables:[],columns:[],keys:[],indexes:[]};expect(compareModel([{id:'u',data}],[],m,'app').sql).toContain('CREATE TABLE `app`.`users`');});
});
