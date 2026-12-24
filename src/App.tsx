import { useEffect } from 'react';
import { invoke, isTauri } from '@tauri-apps/api/core';
import MainLayout from './layouts/MainLayout';
import './App.css';
export default function App(){
 useEffect(()=>{if(!isTauri())return; const timer=window.setTimeout(()=>{void invoke('finish_startup').catch(console.error);},1500);return ()=>window.clearTimeout(timer);},[]);
 return <MainLayout/>;
}
