import {describe,it,expect} from 'vitest';
import {createTransferProfileStore} from '../src/features/transfer/advanced-transfer-profiles';
import type {AdvancedTransferPlan} from '../src/features/transfer/advanced-transfer-plan';
const plan:AdvancedTransferPlan={version:1,direction:'export',format:'csv',connectionId:'local',database:'demo',table:'users',columns:['id'],batchSize:100,errorPolicy:'stop'};
function setup(){let raw:string|null=null;const storage={getItem:()=>raw,setItem:(_:string,v:string)=>{raw=v;}};return {storage,store:createTransferProfileStore(storage)};}
describe('transfer profiles',()=>{
 it('persists and reloads',()=>{const {store,storage}=setup();store.save({id:'a',name:'Daily',plan});expect(createTransferProfileStore(storage).get('a')?.plan).toEqual(plan);});
 it('updates and deletes',()=>{const {store}=setup();store.save({id:'a',name:'Daily',plan});store.save({id:'a',name:'Weekly',plan});expect(store.list()).toHaveLength(1);expect(store.get('a')?.name).toBe('Weekly');store.remove('a');expect(store.list()).toEqual([]);});
 it('rejects duplicate names',()=>{const {store}=setup();store.save({id:'a',name:'Daily',plan});expect(()=>store.save({id:'b',name:'daily',plan})).toThrow();});
 it('excludes extra credentials',()=>{const {store,storage}=setup();const extra={...plan,password:'secret'};store.save({id:'a',name:'Daily',plan:extra});expect(storage.getItem()).not.toContain('secret');});
 it('does not overwrite corrupt storage',()=>{const {store,storage}=setup();storage.setItem('','bad');expect(()=>store.save({id:'a',name:'Daily',plan})).toThrow();expect(storage.getItem()).toBe('bad');});
});
