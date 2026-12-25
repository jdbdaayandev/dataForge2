import {useRef,useState} from 'react';
import {invoke} from '@tauri-apps/api/core';
import {Button} from '../../components/ui';
export default function ReportButton({kind,report,disabled=false}:{kind:'structure'|'data';report:object;disabled?:boolean}){
 const lock=useRef(false);const [busy,B]=useState(false),[message,M]=useState('');
 async function save(){if(lock.current||disabled)return;lock.current=true;B(true);M('');try{const content=JSON.stringify({version:1,exportedAt:new Date().toISOString(),...report},null,2);const path=await invoke<string>('comparison_save_report',{kind,content});M('Saved: '+path);}catch(e){M('Report not saved: '+String(e));}finally{lock.current=false;B(false);}}
 return <div><Button size="compact" disabled={disabled||busy} onClick={()=>void save()}>{busy?'Saving…':'Save JSON report'}</Button>{message&&<p role="status" style={{overflowWrap:'anywhere'}}>{message}</p>}</div>;
}
