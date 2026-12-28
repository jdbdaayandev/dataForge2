import {localBackupHistory} from './backup-history';
import {backupStructure} from './backup.service';
import {ScheduledBackupExecutor} from './backup-execution';
export const scheduledBackupExecutor=new ScheduledBackupExecutor(backupStructure,undefined,undefined,entry=>{try{localBackupHistory().append(entry);window.dispatchEvent(new Event("hexora:backup-history"));}finally{window.dispatchEvent(new CustomEvent("hexora:backup-notice",{detail:entry}));}});
