import {describe,it,expect} from 'vitest';
import {createAnonymizationProfileStore,exportAnonymizationProfile,importAnonymizationProfile,validateAnonymizationProfile} from '../src/features/anonymization/anonymization-profiles';
const p={version:1,id:'demo',name:'UAT',rules:[{table:'users',column:'email',kind:'synthetic',replacement:'email'}],relationships:[]};
function store(){let raw:string|null=null;return createAnonymizationProfileStore({getItem:()=>raw,setItem:(_,v)=>{raw=v;}});}
describe('anonymization profiles',()=>{
 it('round trips',()=>expect(importAnonymizationProfile(exportAnonymizationProfile(p))).toEqual(p));
 it('rejects secret fields',()=>expect(()=>validateAnonymizationProfile({...p,secret:'key'})).toThrow());
 it('rejects duplicate rules',()=>expect(()=>validateAnonymizationProfile({...p,rules:[...p.rules,...p.rules]})).toThrow());
 it('requires explicit replacement',()=>{const s=store();s.save(p);expect(()=>s.save(p)).toThrow();s.save({...p,name:'New'},true);expect(s.list()[0].name).toBe('New');});
 it('removes profiles',()=>{const s=store();s.save(p);expect(s.remove(p.id)).toBe(true);expect(s.list()).toEqual([]);});
});
