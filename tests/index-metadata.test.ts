import {describe,it,expect} from 'vitest';
import {metadataQueries,parseMetadata,analyzeSnapshot,collectIndexMetadata} from '../src/features/index-advisor/index-metadata';
const row=(name:string,seq='1',col='x')=>({Key_name:name,Seq_in_index:seq,Column_name:col,Non_unique:'1',Index_type:'BTREE',Collation:'A',Sub_part:null});
const cols=[{Field:'x'},{Field:'y'}];
describe('index metadata',()=>{
 it('quotes identifiers',()=>expect(metadataQueries('a`b','t')[0]).toBe('SHOW INDEX FROM `a``b`.`t`'));
 it('orders parts',()=>expect(parseMetadata([row('a','2','y'),row('a')],cols,[]).indexes[0].parts.map(p=>p.column)).toEqual(['x','y']));
 it('rejects incomplete parts',()=>expect(()=>parseMetadata([row('a','2')],cols,[])).toThrow());
 it('protects foreign key supporting indexes',()=>expect(analyzeSnapshot(parseMetadata([row('a'),row('b')],cols,[{CONSTRAINT_NAME:'fk',COLUMN_NAME:'x',ORDINAL_POSITION:'1'}]))).toEqual([]));
 it('rejects unknown candidates',()=>expect(()=>analyzeSnapshot(parseMetadata([],cols,[]),[{columns:['z'],reason:'test'}])).toThrow());
 it('collects three queries',async()=>{let n=0;await collectIndexMetadata(async()=>[[],cols,[]][n++],'c','db','t');expect(n).toBe(3);});
});
