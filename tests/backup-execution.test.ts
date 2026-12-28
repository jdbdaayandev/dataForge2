import {describe,it,expect} from 'vitest';
import {buildBackupInput,ScheduledBackupExecutor} from '../src/features/backup/backup-execution';
import type {ScheduledBackupTask} from '../src/features/backup/backup-schedule';
const id='12345678-1234-1234-1234-123456789abc';
const task:ScheduledBackupTask={id:'t',name:'Test',enabled:false,connectionId:'c',database:'a/b',tables:['t'],directory:'C:\\backups',includeStructure:true,includeData:true,includeObjects:false,compressed:true,schedule:{kind:'daily',hour:1,minute:0}};
describe('scheduled execution',()=>{
 it('builds safe unique file paths',()=>{expect(buildBackupInput(task,id,0).destination).toBe(`C:\\backups\\hexora-a_b-1970-01-01T00-00-00-000Z-${id}.sql.gz`);});
 it('rejects relative paths',()=>{expect(()=>buildBackupInput({...task,directory:'../backup'},id,0)).toThrow();});
 it('rejects invalid contents',()=>{expect(()=>buildBackupInput({...task,includeStructure:false,includeObjects:true},id,0)).toThrow();});
 it('blocks overlap and releases after failure',async()=>{let reject!:(e:Error)=>void;const executor=new ScheduledBackupExecutor(()=>new Promise((_,r)=>{reject=r;}),()=>id,()=>0);const first=executor.run(task);await expect(executor.run(task)).rejects.toThrow('already running');reject(Error('failed'));await expect(first).rejects.toThrow('failed');const second=executor.run(task);reject(Error('again'));await expect(second).rejects.toThrow('again');});
});
