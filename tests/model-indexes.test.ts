import {describe,it,expect} from 'vitest';
import {newTable,newColumn,validateTable} from '../src/features/modeling/model-schema';
import {generateModelSql} from '../src/features/modeling/model-sql';
import {parseModel,serializeModel} from '../src/features/modeling/model-file';
function fixture(){const data=newTable('users');data.columns.push(newColumn('email'));data.indexes=[{id:'i',name:'uq_email',unique:true,columns:[data.columns[1].id]}];return {id:'t',position:{x:0,y:0},data};}
describe('model indexes',()=>{it('generates unique indexes',()=>expect(generateModelSql([fixture()],[])).toContain('UNIQUE KEY `uq_email` (`email`)'));it('preserves indexes in saved models',()=>{const n=fixture();expect(parseModel(serializeModel([n],[],false,[])).nodes[0].data.indexes).toEqual(n.data.indexes);});it('rejects missing columns',()=>{const n=fixture();n.data.indexes![0].columns=['missing'];expect(validateTable(n.data,[])).toContain('missing');});it('opens legacy models',()=>{const n=fixture();delete n.data.indexes;expect(parseModel(serializeModel([n],[],false,[])).nodes[0].data.indexes).toEqual([]);});});
