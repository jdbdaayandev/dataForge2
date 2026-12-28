import { describe, it, expect } from 'vitest';
import { compareSnapshots, type SchemaSnapshot } from '../src/features/change-history/change-engine';
const base: SchemaSnapshot = {connectionId:'local',database:'db',capturedAt:1,complete:true,tables:[{name:'users',columns:[{name:'id',type:'int',nullable:false,ordinal:1}]}]};
const next = {...base,capturedAt:2};
describe('change history',()=>{
 it('detects no changes',()=>expect(compareSnapshots(base,next).changes).toEqual([]));
 it('detects table removal',()=>expect(compareSnapshots(base,{...next,tables:[]}).changes[0].kind).toBe('table-removed'));
 it('detects table addition',()=>expect(compareSnapshots({...base,tables:[]},next).changes[0].kind).toBe('table-added'));
 it('detects column modification',()=>expect(compareSnapshots(base,{...next,tables:[{name:'users',columns:[{name:'id',type:'bigint',nullable:false,ordinal:1}]}]}).changes[0].kind).toBe('column-modified'));
 it('rejects incomplete snapshots',()=>expect(()=>compareSnapshots(base,{...next,complete:false})).toThrow());
 it('rejects different scopes',()=>expect(()=>compareSnapshots(base,{...next,database:'other'})).toThrow());
 it('rejects reversed timestamps',()=>expect(()=>compareSnapshots(next,base)).toThrow());
});
