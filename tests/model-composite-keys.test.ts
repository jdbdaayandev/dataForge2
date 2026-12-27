import {describe,it,expect} from 'vitest';
import {newTable,newColumn} from '../src/features/modeling/model-schema';
import {validateForeignKey,type ForeignKey} from '../src/features/modeling/model-relationships';
import {generateModelSql} from '../src/features/modeling/model-sql';
import {parseModel,serializeModel} from '../src/features/modeling/model-file';
function fixture(){const parent=newTable('parent'),child=newTable('child');parent.columns.push({...newColumn('tenant'),type:'BIGINT',length:'',primary:true,nullable:false});child.columns.push({...newColumn('tenant'),type:'BIGINT',length:''});const pairs=parent.columns.map((p,i)=>({parentColumn:p.id,childColumn:child.columns[i].id}));const f:ForeignKey={name:'fk_child_parent',...pairs[0],pairs,onDelete:'RESTRICT',onUpdate:'CASCADE'};const nodes=[{id:'c',position:{x:0,y:0},data:child},{id:'p',position:{x:0,y:0},data:parent}];const edges=[{id:'e',source:'c',target:'p',data:f}];return {parent,child,f,pairs,nodes,edges};}
describe('composite foreign keys',()=>{
 it('generates ordered SQL and round trips',()=>{const {nodes,edges,pairs}=fixture();expect(generateModelSql(nodes,edges)).toContain('FOREIGN KEY (`id`, `tenant`) REFERENCES `parent` (`id`, `tenant`)');const model=parseModel(serializeModel(nodes,edges,false,[]));expect(model.version).toBe(2);expect(model.edges[0].data.pairs).toEqual(pairs);});
 it('rejects wrong key order',()=>{const {f,pairs,child,parent}=fixture();expect(validateForeignKey({...f,pairs:[...pairs].reverse()},child,parent,[])).not.toBeNull();});
 it('rejects SET NULL on any nonnullable child',()=>{const {f,child,parent}=fixture();expect(validateForeignKey({...f,onDelete:'SET NULL'},child,parent,[])).not.toBeNull();});
 it('rejects duplicate mappings',()=>{const {f,pairs,child,parent}=fixture();expect(validateForeignKey({...f,pairs:[pairs[0],pairs[0]]},child,parent,[])).not.toBeNull();});
 it('preserves legacy single keys',()=>{const {f,child,parent,nodes,edges}=fixture();parent.columns[1].primary=false;delete f.pairs;expect(validateForeignKey(f,child,parent,[])).toBeNull();expect(parseModel(serializeModel(nodes,edges,false,[])).version).toBe(1);});
});
