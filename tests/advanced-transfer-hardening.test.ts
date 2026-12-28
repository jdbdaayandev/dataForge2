import {describe,it,expect} from 'vitest';
import {createAdvancedTransferPlan,type AdvancedTransferPlan} from '../src/features/transfer/advanced-transfer-plan';
import {compileTransformations} from '../src/features/transfer/advanced-transformation';
import {runTransferQueue,type QueueAdapter} from '../src/features/transfer/advanced-transfer-queue';
const plan:AdvancedTransferPlan={version:1,direction:'import',format:'csv',connectionId:'local',database:'demo',table:'t',columns:['id'],batchSize:1,errorPolicy:'stop'};
describe('advanced transfer hardening',()=>{
 it('rejects sparse plan columns',()=>expect(()=>createAdvancedTransferPlan({...plan,columns:new Array<string>(1)})).toThrow());
 it('rejects sparse source rows',()=>expect(()=>compileTransformations(['id'],[])(new Array<string>(1))).toThrow());
 it('rejects mismatched adapter columns before writing and closes adapter',async()=>{
 let writes=0,closed=0;
 const adapter:QueueAdapter={options:{sources:['id'],targets:[{name:'other',nullable:false,hasDefault:false,generated:false,autoIncrement:false,type:{kind:'integer',bits:8,unsigned:true}}],mappings:[{source:'id',target:'other'}],rules:[],batchSize:1,invalidPolicy:'stop'},source:(async function*(){yield ['1'];})(),sink:{async write(){writes++;return 1;}},async close(){closed++;}};
 const result=await runTransferQueue([{id:'a',plan}],async()=>adapter);
 expect(result.status).toBe('failed');expect(writes).toBe(0);expect(closed).toBe(1);
 });
});
