import {describe,it,expect} from 'vitest';
import {filterDependencies,dependencyReportText} from '../src/features/objects/object-dependencies';
const a={database:'shop',name:'orders',kind:'table',relation:'References'};
const b={...a,kind:'view',relation:'Referenced by'};
describe('object dependencies',()=>{
 it('deduplicates exact rows',()=>expect(filterDependencies([a,a,b])).toEqual([a,b]));
 it('filters case insensitively',()=>expect(filterDependencies([a,b],' ORDERS ')).toEqual([a,b]));
 it('filters relationship exactly',()=>expect(filterDependencies([a,b],'','References')).toEqual([a]));
 it('retains warnings in copied report',()=>expect(JSON.parse(dependencyReportText({rows:[a,a],warnings:['limited']}))).toMatchObject({rows:[a],warnings:['limited']}));
});
