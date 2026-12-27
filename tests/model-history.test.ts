import {describe,it,expect} from 'vitest';
import {ModelHistory} from '../src/features/modeling/model-history';
describe('model history',()=>{
 const create=()=>new ModelHistory(0,(a,b)=>a===b,2);
 it('undoes and redoes',()=>{const h=create();h.record(1);h.record(2);expect(h.undo()).toBe(1);expect(h.redo()).toBe(2);});
 it('ignores identical snapshots',()=>{const h=create();expect(h.record(0)).toBe(false);expect(h.canUndo).toBe(false);});
 it('clears redo on new edits',()=>{const h=create();h.record(1);h.undo();h.record(2);expect(h.canRedo).toBe(false);});
 it('bounds history',()=>{const h=create();h.record(1);h.record(2);h.record(3);expect(h.undo()).toBe(2);expect(h.undo()).toBe(1);expect(h.undo()).toBeUndefined();});
});
