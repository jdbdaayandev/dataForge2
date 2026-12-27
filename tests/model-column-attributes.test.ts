import { describe, it, expect } from 'vitest';
import { newTable, newColumn, validateTable } from '../src/features/modeling/model-schema';
import { generateModelSql } from '../src/features/modeling/model-sql';
import { parseModel, serializeModel } from '../src/features/modeling/model-file';
describe('model column attributes',()=>{
 it('generates unsigned and timestamp attributes and preserves them in files',()=>{
 const data=newTable('users');data.columns[0].unsigned=true;
 data.columns.push({...newColumn('updated_at'),type:'TIMESTAMP',length:'3',defaultValue:'CURRENT_TIMESTAMP',onUpdateCurrentTimestamp:true});
 const node={id:'t',position:{x:0,y:0},data};
 expect(generateModelSql([node],[])).toContain('ON UPDATE CURRENT_TIMESTAMP(3)');
 expect(generateModelSql([node],[])).toContain('BIGINT UNSIGNED');
 expect(parseModel(serializeModel([node],[],false,[])).nodes[0].data.columns[0].unsigned).toBe(true);
 });
 it('rejects unsupported precision',()=>{const t=newTable('users');t.columns.push({...newColumn('stamp'),type:'TIMESTAMP',length:'7'});expect(validateTable(t,[])).not.toBeNull();});
});
