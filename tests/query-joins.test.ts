import {describe,it,expect} from 'vitest';
import {selectSql,foreignJoins,type Table,type Join} from '../src/features/query-builder/query-design';
const tables:Table[]=['users','orders','items'].map(name=>({name,columns:[{name:'id',type:'int',primary:true},{name:'parent_id',type:'int',primary:false}]}));
const j:Join={id:'a',from:'orders',to:'users',left:'parent_id',right:'id',type:'LEFT'};
describe('visual joins',()=>{
 it('reverses outer join when root is target',()=>expect(selectSql('db',tables.slice(0,2),{users:['id']},[j])).toContain('RIGHT JOIN `db`.`orders` ON `orders`.`parent_id` = `users`.`id`'));
 it('preserves outer join direction',()=>expect(selectSql('db',[tables[1],tables[0]],{users:['id']},[j])).toContain('LEFT JOIN `db`.`users`'));
 it('blocks disconnected tables',()=>expect(selectSql('db',tables,{users:['id']},[j])).toMatch(/^--/));
 it('blocks duplicate edges',()=>expect(selectSql('db',tables.slice(0,2),{users:['id']},[j,{...j,id:'b'}])).toMatch(/^--/));
 it('rejects unknown columns',()=>expect(selectSql('db',tables.slice(0,2),{users:['id']},[{...j,left:'missing'}])).toMatch(/^--/));
 it('skips composite foreign keys',()=>expect(foreignJoins({tables:[],columns:[],keys:[['orders','fk','parent_id','db','users','id'],['orders','fk','id','db','users','parent_id']]},'db')).toEqual([]));
});
