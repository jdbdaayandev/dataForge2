import {useEffect,useState} from 'react';
import {backupNotice,type BackupNotice} from './backup-recovery';
import type {BackupHistoryEntry} from './backup-history';
import {Button} from '../../components/ui';
import './backup-notifications.css';
export default function BackupNotifications(){
 const [notice,setNotice]=useState<BackupNotice|null>(null);
 useEffect(()=>{const receive=(event:Event)=>{const entry=(event as CustomEvent<BackupHistoryEntry>).detail;if(entry)setNotice(backupNotice(entry));};window.addEventListener('hexora:backup-notice',receive);return ()=>window.removeEventListener('hexora:backup-notice',receive);},[]);
 if(!notice)return null;
 return <aside className="hex-backup-notice" role={notice.status==='unconfirmed'?'alert':'status'}><span>{notice.message} Open Scheduled backups for execution history.</span><Button size="compact" onClick={()=>setNotice(null)}>Dismiss</Button></aside>;
}
