import './create-account.css';
import { Pencil, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { Button, Dialog, Input } from '../../components/ui';

type Props={connectionId:string;account:{user:string;host:string};mode:'rename'|'delete';onClose:()=>void;onDone:()=>void;onUncertain:()=>void};
export default function ModifyAccount({connectionId,account,mode,onClose,onDone,onUncertain}:Props){
 const [name,setName]=useState('');
 const [confirmation,setConfirmation]=useState('');
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [attempted,setAttempted]=useState(false);
 const running=useRef(false);
 const deleting=mode==='delete';
 const identity=`${account.user}@${account.host}`;
 const valid=confirmation===identity&&(deleting||(/^[A-Za-z0-9_-]{1,16}$/.test(name)&&name!==account.user))&&!attempted;
 function close(){if(!running.current)onClose();}
 async function submit(){
  if(!valid||running.current)return;
  running.current=true;setBusy(true);setError('');setAttempted(true);
  try{await invoke('database_modify_account',{connectionId,user:account.user,host:account.host,newUser:deleting?null:name,confirmed:true});onDone();}
  catch(e){setError(typeof e==='string'?e:'Account modification not confirmed. Refresh and verify before retrying.');onUncertain();}
  finally{running.current=false;setBusy(false);}
 }
 return <Dialog open title={deleting?'Delete database account':'Rename database account'} size="compact" icon={deleting?<Trash2/>:<Pencil/>} onClose={close} footer={<><Button disabled={busy} onClick={close}>{attempted?'Close':'Cancel'}</Button><Button variant={deleting?'danger':'primary'} loading={busy} disabled={!valid} onClick={()=>void submit()}>{deleting?<Trash2/>:<Pencil/>}{deleting?'Delete account':'Rename account'}</Button></>}>
  <form className="hex-create-account" onSubmit={e=>{e.preventDefault();void submit();}}>
   <label>Account<Input readOnly value={identity}/></label>
   {!deleting&&<label>New username<Input value={name} maxLength={16} disabled={busy||attempted} onChange={e=>setName(e.target.value)}/></label>}
   <p>{deleting?'This removes the account and its grants. Existing sessions may remain active.':'The host remains unchanged. Existing grants are normally retained.'} Check application credentials and object DEFINER dependencies before continuing.</p>
   <label>Type {identity} to confirm<Input value={confirmation} disabled={busy||attempted} onChange={e=>setConfirmation(e.target.value)} autoComplete="off"/></label>
   {error&&<p role="alert">{error}</p>}
  </form>
 </Dialog>;
}
