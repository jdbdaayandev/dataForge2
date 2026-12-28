import {describe,it,expect} from 'vitest';
import {nextBackupRun,dueBackups,BackupRunGuard,validateTask,type ScheduledBackupTask} from '../src/features/backup/backup-schedule';
const task:ScheduledBackupTask={id:'a',name:'Daily',enabled:true,connectionId:'local',database:'demo',tables:['users'],directory:'backups',includeStructure:true,includeData:true,includeObjects:false,compressed:false,schedule:{kind:'daily',hour:2,minute:0}};
describe('backup scheduling',()=>{
 it('rolls daily schedule forward at exact boundary',()=>expect(nextBackupRun(task.schedule,Date.UTC(2026,11,28,2))).toBe(Date.UTC(2026,11,29,2)));
 it('rolls weekly schedule forward',()=>expect(nextBackupRun({kind:'weekly',weekday:1,hour:2,minute:0},Date.UTC(2026,11,28,3))).toBe(Date.UTC(2027,0,4,2)));
 it('uses anchored intervals',()=>expect(nextBackupRun({kind:'interval',minutes:5,anchorMs:0},310000)).toBe(600000));
 it('rejects empty selection',()=>expect(()=>validateTask({...task,tables:[]})).toThrow());
 it('excludes running tasks',()=>expect(dueBackups([task],new Map([['a',0]]),1,new Set(['a']))).toEqual([]));
 it('releases guard after failure',async()=>{const guard=new BackupRunGuard();await expect(guard.run(task,async()=>{throw Error('failed')})).rejects.toThrow();await expect(guard.run(task,async()=>1)).resolves.toBe(1);});
 it('prevents overlapping runs',async()=>{const guard=new BackupRunGuard();let release!:()=>void;const first=guard.run(task,()=>new Promise<void>(r=>{release=r}));await expect(guard.run(task,async()=>1)).rejects.toThrow();release();await first;});
});
