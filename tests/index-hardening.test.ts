import {it,expect} from 'vitest';
import {parseMetadata,analyzeSnapshot} from '../src/features/index-advisor/index-metadata';
const row={Key_name:'a',Seq_in_index:'1',Column_name:'x',Non_unique:'1',Index_type:'BTREE',Collation:'A',Sub_part:null};
const cols=[{Field:'x'},{Field:'y'}];
it('rejects inconsistent uniqueness',()=>expect(()=>parseMetadata([row,{...row,Seq_in_index:'2',Column_name:'y',Non_unique:'0'}],cols,[])).toThrow());
it('rejects duplicate columns',()=>expect(()=>parseMetadata([], [{Field:'x'},{Field:'X'}],[])).toThrow());
it('rejects incomplete foreign keys',()=>expect(()=>parseMetadata([row],cols,[{CONSTRAINT_NAME:'fk',COLUMN_NAME:'x',ORDINAL_POSITION:'2'}])).toThrow());
it('excludes unknown visibility from coverage',()=>expect(analyzeSnapshot(parseMetadata([{...row,Visible:'UNKNOWN'}],cols,[]),[{columns:['x'],reason:'filter'}])[0].kind).toBe('missing-candidate'));
