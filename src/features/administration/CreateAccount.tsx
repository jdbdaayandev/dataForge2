import { useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { Button, Dialog, Input } from '../../components/ui';

export default function CreateAccount({connectionId,onClose,onCreated}:{connectionId:string;onClose:()=>void;onCreated:()=>void}) {
 const [user,setUser]=useState('');
 const [host,setHost]=useState('localhost');
 const [password,setPassword]=useState('');
 const [confirmation,setConfirmation]=useState('');
 const [wildcard,setWildcard]=useState(false);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const running=useRef(false);
 const broad= /[%_]/.test(host);
 const valid=/^[A-Za-z0-9_-]{1,16}$/.test(user)&&/^[A-Za-z0-9.\-_: %]{1,60}$/.test(host)&&!host.includes(' ')&&/^[!-~]{12,128}$/.test(password)&&!/[\\']/.test(password)&&password===confirmation&&(!broad||wildcard);
 function close(){if(!running.current){setPassword('');setConfirmation('');onClose();}}
 async function create(){
  if(!valid||running.current)return;
  running.current=true;setBusy(true);setError('');
  try {
   await invoke('database_create_account',{connectionId,user,host,password,confirmWildcard:wildcard});
   setPassword('');setConfirmation('');onCreated();
  } catch {setPassword('');setConfirmation('');setError('Creation was not confirmed. Refresh the account inventory before retrying. Check permissions, password policy and account existence.');}
  finally {running.current=false;setBusy(false);}
 }
 return <Dialog open title="Create database user" size="compact" onClose={close} footer={<><Button disabled={busy} onClick={close}>Cancel</Button><Button variant="primary" loading={busy} disabled={!valid} onClick={()=>void create()}>Create user</Button></>}>
  <form className="hex-create-account" autoComplete="off" onSubmit={e=>{e.preventDefault();void create();}}>
   <label>Username<Input value={user} maxLength={16} disabled={busy} onChange={e=>setUser(e.target.value)}/></label>
   <label>Host<Input value={host} maxLength={60} disabled={busy} onChange={e=>{setHost(e.target.value);setWildcard(false);}}/></label>
   {broad&&<label><input type="checkbox" checked={wildcard} disabled={busy} onChange={e=>setWildcard(e.target.checked)}/> Allow wildcard host matching</label>}
   <label>Password<Input type="password" autoComplete="new-password" value={password} maxLength={128} disabled={busy} onChange={e=>setPassword(e.target.value)}/></label>
   <label>Confirm password<Input type="password" autoComplete="new-password" value={confirmation} maxLength={128} disabled={busy} onChange={e=>setConfirmation(e.target.value)}/></label>
   <p>Use 12–128 printable ASCII characters without spaces, single quotes or backslashes. No additional privileges are granted. Use verified TLS for remote servers.</p>
   {confirmation&&password!==confirmation&&<p role="alert">Passwords do not match.</p>}
   {error&&<p role="alert">{error}</p>}
  </form>
 </Dialog>;
}
