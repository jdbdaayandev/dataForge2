import {describe,it,expect} from 'vitest';
import {WorkflowScheduler} from '../src/features/automation/workflow-scheduler';
const setup=()=>{let raw:string|null=null;let calls=0;const store={getItem:()=>raw,setItem:(_:string,v:string)=>{raw=v;}};const scheduler=new WorkflowScheduler(store,async()=>{calls++;return {status:'succeeded',tasks:[]};});scheduler.save({id:'s',workflowId:'w',enabled:true,intervalMinutes:1,nextRunAt:60000,blocked:false});return {scheduler,store,calls:()=>calls};};
describe('workflow scheduler',()=>{
 it('runs once and advances',async()=>{const {scheduler,calls}=setup();expect(await scheduler.tick(60000)).toBe('succeeded');expect(await scheduler.tick(60000)).toBe('idle');expect(calls()).toBe(1);});
 it('skips missed runs',async()=>{const {scheduler,calls}=setup();expect(await scheduler.tick(180000)).toBe('missed');expect(calls()).toBe(0);expect(scheduler.list()[0].nextRunAt).toBe(240000);});
 it('blocks uncertain execution across restart',async()=>{const {store}=setup();const s=new WorkflowScheduler(store,async()=>{throw Error('lost');});expect(await s.tick(60000)).toBe('blocked');const restarted=new WorkflowScheduler(store,async()=>({status:'succeeded',tasks:[]}));expect(await restarted.tick(120000)).toBe('idle');expect(restarted.list()[0].blocked).toBe(true);});
 it('prevents overlapping ticks',async()=>{const {scheduler}=setup();const pending=scheduler.tick(60000);expect(await scheduler.tick(60000)).toBe('busy');await pending;});
});
