import {describe,it,expect} from 'vitest';
import {previewAnonymization} from '../src/features/anonymization/anonymization-preview';
const tables=[{id:'users',columns:[{name:'name',nullable:false,protected:false,maxCharacters:80}]}];
const profile={version:1,id:'demo',name:'Demo',rules:[{table:'users',column:'name',kind:'redact'}],relationships:[]};
const key=new Uint8Array(32);
describe('anonymization preview',()=>{
 it('does not expose values or mutate rows',async()=>{const row=['Private Name'];const r=await previewAnonymization(profile,tables,[{table:'users',rows:[row]}],key);expect(r.tables[0].changed).toBe(1);expect(JSON.stringify(r)).not.toContain(row[0]);expect(row[0]).toBe('Private Name');});
 it('bounds sampling',async()=>{const r=await previewAnonymization(profile,tables,[{table:'users',rows:[['a'],['b']]}],key,1);expect(r.checked).toBe(1);expect(r.tables[0].truncated).toBe(true);});
 it('reports invalid rows without values',async()=>{const r=await previewAnonymization(profile,tables,[{table:'users',rows:[[null]]}],key);expect(r.invalid).toBe(1);});
 it('rejects protected columns',async()=>{await expect(previewAnonymization(profile,[{id:'users',columns:[{...tables[0].columns[0],protected:true}]}],[],key)).rejects.toThrow();});
 it('reports missing samples',async()=>{expect((await previewAnonymization(profile,tables,[],key)).unsampledTables).toEqual(['users']);});
});
