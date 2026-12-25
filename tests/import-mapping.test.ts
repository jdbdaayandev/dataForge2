import { describe,it,expect } from 'vitest';
import { autoMap,mappingErrors,type DestinationColumn } from '../src/features/transfer/import-mapping';
const fields:DestinationColumn[]=[{name:'id',type:'int',nullable:false,defaultValue:null,extra:'auto_increment'},{name:'name',type:'varchar(100)',nullable:false,defaultValue:null,extra:''},{name:'note',type:'text',nullable:true,defaultValue:null,extra:''}];
describe('import mapping',()=>{
 it('matches case insensitively and skips automatic fields',()=>expect(autoMap(['ID','NAME','note'],fields)).toEqual([null,'name','note']));
 it('does not auto map duplicate headers twice',()=>expect(autoMap(['name','NAME'],fields)).toEqual(['name',null]));
 it('rejects duplicate mappings',()=>expect(mappingErrors(['name','name'],fields,2)).toContain('Duplicate destination: name'));
 it('requires mandatory fields',()=>expect(mappingErrors(['note'],fields,1)).toContain('Required destination not mapped: name'));
 it('accepts optional omissions',()=>expect(mappingErrors(['name',null],fields,2)).toEqual([]));
 it('rejects automatic destinations',()=>expect(mappingErrors(['id','name'],fields,2)).toContain('Unavailable destination: id'));
});
