import {describe,it,expect} from 'vitest';
import {isDesign,readDesigns,writeDesigns,type SavedDesign} from '../src/features/query-builder/saved-designs';
import {emptyOptions} from '../src/features/query-builder/query-options';
const design:SavedDesign={id:'1',name:'Example',source:'local',schema:'test',nodes:[{id:'users',position:{x:20,y:30}}],selected:{users:['id']},joins:[],filters:[],options:emptyOptions()};
describe('saved visual designs',()=>{
 it('round trips',()=>{let raw='';writeDesigns([design],{setItem:(_,v)=>{raw=v;}});expect(readDesigns({getItem:()=>raw})).toEqual([design]);});
 it('rejects invalid positions',()=>expect(isDesign({...design,nodes:[{id:'users',position:{x:null,y:0}}]})).toBe(false));
 it('rejects malformed options',()=>expect(isDesign({...design,options:{}})).toBe(false));
 it('rejects corrupt storage',()=>expect(()=>readDesigns({getItem:()=>'{'})).toThrow());
 it('enforces capacity',()=>expect(()=>writeDesigns(Array(101).fill(design),{setItem:()=>{throw new Error('unexpected write');}})).toThrow('100-design'));
});
