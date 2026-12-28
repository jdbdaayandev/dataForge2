import {useEffect} from 'react';
import {isTauri} from '@tauri-apps/api/core';
import {localBackupTaskStore} from './backup-task-store';
import {scheduledBackupExecutor} from './backup-execution.service';
import {BackupBackgroundScheduler} from './backup-background';
export function useBackupBackground(){
 useEffect(()=>{
  if(!isTauri())return;
  const scheduler=new BackupBackgroundScheduler(localBackupTaskStore(),scheduledBackupExecutor,event=>{
   if(event.status==='failed')console.error('Scheduled backup not confirmed',event);
   else console.info('Scheduled backup completed',event);
   window.dispatchEvent(new CustomEvent('hexora:backup-finished',{detail:event}));
  });
  const tick=()=>{void scheduler.tick().catch(e=>console.error('Scheduled backup scheduler blocked',e));};
  const timer=window.setInterval(tick,15000);
  return ()=>window.clearInterval(timer);
 },[]);
}
