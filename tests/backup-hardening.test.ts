import {describe,it,expect} from 'vitest';
import {ScheduledBackupExecutor} from '../src/features/backup/backup-execution';
import {BackupTaskStore} from '../src/features/backup/backup-task-store';
import {BackupBackgroundScheduler} from '../src/features/backup/backup-background';
import type {ScheduledBackupTask} from '../src/features/backup/backup-schedule';
import type {BackupHistoryEntry} from '../src/features/backup/backup-history';
const task:ScheduledBackupTask={id:'t',name:'Test',enabled:true,connectionId:'c',database:'db',tables:['t'],directory:'C:\\backup',includeStructure:true,includeData:true,includeObjects:false,compressed:false,schedule:{kind:'interval',minutes:5,anchorMs:0}};
const id='12345678-1234-1234-1234-123456789abc';
describe('backup hardening',()=>{
 it('rejects mismatched receipts',async()=>{const entries:BackupHistoryEntry[]=[];const executor=new ScheduledBackupExecutor(async()=>({tables:1,rows:'1',bytes:'1',destination:'wrong'}),()=>id,()=>300000,e=>entries.push(e));await expect(executor.run(task)).rejects.toThrow('receipt');expect(entries[0].status).toBe('unconfirmed');expect(executor.busy).toBe(false);});
 it('does not execute if claiming fails',async()=>{let raw:string|null=null,blocked=false,calls=0;const store=new BackupTaskStore({getItem:()=>raw,setItem:(_,v)=>{if(blocked)throw Error('storage');raw=v;}});store.upsert(task,0);blocked=true;const executor=new ScheduledBackupExecutor(async i=>{calls++;return {tables:1,rows:'1',bytes:'1',destination:i.destination};},()=>id,()=>300000);await expect(new BackupBackgroundScheduler(store,executor,()=>{},()=>300000).tick()).rejects.toThrow('storage');expect(calls).toBe(0);});
});
