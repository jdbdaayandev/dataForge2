import {describe,it,expect} from 'vitest';
import {previewTransfer,type ValidationColumn} from '../src/features/transfer/advanced-validation';
const base={name:'id',nullable:false,hasDefault:false,generated:false,autoIncrement:false};
const run=(type:ValidationColumn['type'],rows:(string|null)[][],limit=100)=>previewTransfer(['id'],[{...base,type}],[{source:'id',target:'id'}],[],rows,limit);
describe('advanced validation',()=>{
 it('preserves unsigned bigint boundaries',()=>expect(run({kind:'integer',bits:64,unsigned:true},[['18446744073709551615'],['18446744073709551616'],['-1']]).invalid).toBe(2));
 it('checks signed bounds',()=>expect(run({kind:'integer',bits:8,unsigned:false},[['-128'],['127'],['128']]).invalid).toBe(1));
 it('rejects decimal overflow and scale loss',()=>expect(run({kind:'decimal',precision:4,scale:2,unsigned:false},[['99.99'],['100'],['1.001']]).invalid).toBe(2));
 it('counts Unicode code points and rejects null',()=>expect(run({kind:'text',maxCharacters:1},[['😀'],['ab'],[null]]).invalid).toBe(2));
 it('bounds sample',()=>expect(run({kind:'text',maxCharacters:5},[['a'],['b']],1).truncated).toBe(true));
 it('rejects malformed rows',()=>expect(run({kind:'text',maxCharacters:5},[[]]).issues[0].code).toBe('transform'));
});
