import {describe,it,expect} from 'vitest';
import {compileMasking} from '../src/features/anonymization/masking-engine';
const columns=[{name:'email',nullable:false,protected:false,maxCharacters:100},{name:'id',nullable:false,protected:true,maxCharacters:20}];
describe('masking engine',()=>{
 it('redacts without modifying input',()=>{const row=['secret','1'];expect(compileMasking(columns,[{column:'email',strategy:{kind:'redact'}}])(row)).toEqual(['********','1']);expect(row[0]).toBe('secret');});
 it('never reveals the entire short value',()=>expect(compileMasking(columns,[{column:'email',strategy:{kind:'partial',keepLast:4}}])(['ab','1'])[0]).toBe('*b'));
 it('rejects protected columns',()=>expect(()=>compileMasking(columns,[{column:'id',strategy:{kind:'redact'}}])).toThrow());
 it('rejects invalid null rules',()=>expect(()=>compileMasking(columns,[{column:'email',strategy:{kind:'null'}}])).toThrow());
 it('rejects sparse rows',()=>expect(()=>compileMasking(columns,[{column:'email',strategy:{kind:'redact'}}])(Array(2))).toThrow());
});
