import BackupNotifications from './features/backup/BackupNotifications';
import {useBackupBackground} from './features/backup/useBackupBackground';
import { useEffect } from 'react';
import { invoke, isTauri } from '@tauri-apps/api/core';
import MainLayout from './layouts/MainLayout';
import './App.css';
import './styles/menu-controls.css';
export default function App(){
 useBackupBackground();
 useEffect(()=>{if(!isTauri())return; const timer=window.setTimeout(()=>{void invoke('finish_startup').catch(console.error);},1500);return ()=>window.clearTimeout(timer);},[]);
 return <><MainLayout/><BackupNotifications/></>;
}
