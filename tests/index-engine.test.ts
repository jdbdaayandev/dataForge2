import { describe, it, expect } from 'vitest';
import { analyzeIndexes, type IndexDefinition } from '../src/features/index-advisor/index-engine';
const idx = (name:string, cols:string[], overrides:Partial<IndexDefinition> = {}):IndexDefinition => ({name,unique:false,primary:false,visible:true,type:'BTREE',parts:cols.map(column=>({column,direction:'ASC',prefixLength:null})),...overrides});
describe('index advisor',()=>{
 it('reports one duplicate',()=>expect(analyzeIndexes([idx('a',['x']),idx('b',['x'])]).map(x=>x.kind)).toEqual(['duplicate']));
 it('reports leading prefix overlap',()=>expect(analyzeIndexes([idx('a',['x']),idx('b',['x','y'])])[0].kind).toBe('redundant-prefix'));
 it('protects unique indexes',()=>expect(analyzeIndexes([idx('a',['x'],{unique:true}),idx('b',['x','y'])])).toEqual([]));
 it('does not treat invisible indexes as coverage',()=>expect(analyzeIndexes([idx('a',['x'],{visible:false})],[{columns:['x'],reason:'filter'}])[0].kind).toBe('missing-candidate'));
 it('does not confuse non-leading columns',()=>expect(analyzeIndexes([idx('a',['x','y'])],[{columns:['y'],reason:'filter'}])).toHaveLength(1));
 it('recognizes composite coverage',()=>expect(analyzeIndexes([idx('a',['x','y'])],[{columns:['x'],reason:'filter'}])).toEqual([]));
 it('rejects duplicate names',()=>expect(()=>analyzeIndexes([idx('a',['x']),idx('A',['y'])])).toThrow());
});
