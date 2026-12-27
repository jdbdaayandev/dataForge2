import {describe,it,expect} from 'vitest';
import {verifyReviewedStep,metadataSignature} from '../src/features/modeling/model-safe-sync';
const r={source:'a',schema:'app',snapshot:'x',signature:'y',statement:'CREATE TABLE `app`.`users` (`id` INT);'};
describe('safe sync',()=>{
 it('accepts reviewed step',()=>expect(()=>verifyReviewedStep(r,r)).not.toThrow());
 it('rejects drift',()=>expect(()=>verifyReviewedStep(r,{...r,signature:'z'})).toThrow());
 it('rejects target changes',()=>expect(()=>verifyReviewedStep(r,{...r,source:'b'})).toThrow());
 it('rejects drops',()=>{const x={...r,statement:'DROP TABLE users'};expect(()=>verifyReviewedStep(x,x)).toThrow();});
 it('requires indexes',()=>expect(()=>metadataSignature({tables:[],columns:[],keys:[]})).toThrow());
});
describe('final synchronization guards',()=>{
 it('rejects a different qualified schema',()=>{const x={...r,statement:'CREATE TABLE `other`.`users` (`id` INT);'};expect(()=>verifyReviewedStep(x,x)).toThrow();});
 it('rejects stacked SQL',()=>{const x={...r,statement:r.statement+' DROP TABLE `app`.`users`;'};expect(()=>verifyReviewedStep(x,x)).toThrow();});
 it('allows semicolons in quoted comments',()=>{const x={...r,statement:"CREATE TABLE `app`.`users` (`id` INT COMMENT 'a; b''c');"};expect(()=>verifyReviewedStep(x,x)).not.toThrow();});
 it('detects changed column order',()=>{const m={tables:[],columns:[['users','a'],['users','b']],keys:[],indexes:[]};expect(metadataSignature(m)).not.toBe(metadataSignature({...m,columns:[...m.columns].reverse()}));});
});
