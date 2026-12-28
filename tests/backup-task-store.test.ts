import {describe,it,expect} from 'vitest';
import {BackupTaskStore} from '../src/features/backup/backup-task-store';
import type {ScheduledBackupTask} from '../src/features/backup/backup-schedule';
const task:ScheduledBackupTask={id:'a',name:'Backup',enabled:true,connectionId:'c',database:'db',tables:['t'],directory:'C:/backups',includeStructure:true,includeData:true,includeObjects:false,compressed:false,schedule:{kind:'interval',minutes:5,anchorMs:0}};
function memory(){let raw:string|null=null;return {getItem:()=>raw,setItem:(_k:string,v:string)=>{raw=v;}};}
describe('backup task storage',()=>{
 it('persists and excludes extra credentials',()=>{const m=memory();new BackupTaskStore(m).upsert({...task,password:'secret'} as ScheduledBackupTask,0);expect(new BackupTaskStore(m).list()[0].nextRun).toBe(300000);expect(m.getItem()).not.toContain('secret');});
 it('preserves due time on rename',()=>{const s=new BackupTaskStore(memory());s.upsert(task,0);expect(s.upsert({...task,name:'New'},600000).nextRun).toBe(300000);});
 it('coalesces missed runs and rejects stale completion',()=>{const s=new BackupTaskStore(memory());s.upsert(task,0);expect(s.advance('a',300000,900000).nextRun).toBe(1200000);expect(()=>s.advance('a',300000,900000)).toThrow();});
 it('does not overwrite corrupt data',()=>{const m=memory();m.setItem('', '{');expect(()=>new BackupTaskStore(m).upsert(task,0)).toThrow();expect(m.getItem()).toBe('{');});
 it('removes tasks',()=>{const s=new BackupTaskStore(memory());s.upsert(task,0);expect(s.remove('a')).toBe(true);expect(s.list()).toEqual([]);});
});
