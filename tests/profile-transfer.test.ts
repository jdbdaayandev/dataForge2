import {describe,it,expect} from 'vitest';
import {encodeProfileFile,decodeProfileFile,mergeProfileFile,PROFILE_FILE_LIMIT,type Profile} from '../src/features/generator/profiles';
const p:Profile={name:'Users',config:{table:'users',rows:10,seed:42,fields:[{name:'id',kind:'sequence'}]}};
describe('profile transfer',()=>{
 it('round trips',()=>expect(decodeProfileFile(encodeProfileFile(p))).toEqual(p));
 it('preserves existing names',()=>expect(mergeProfileFile([p],encodeProfileFile(p)).items.map(x=>x.name)).toEqual(['Users','Users (2)']));
 it('rejects unsupported and oversized files',()=>{expect(()=>decodeProfileFile('{}')).toThrow();expect(()=>decodeProfileFile('x'.repeat(PROFILE_FILE_LIMIT+1))).toThrow();});
 it('rejects invalid config',()=>expect(()=>encodeProfileFile({...p,config:{...p.config,rows:0}})).toThrow());
});
