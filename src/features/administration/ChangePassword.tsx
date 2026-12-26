import { useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { Button, Dialog, Input } from '../../components/ui';

export default function ChangePassword({connectionId,account,onClose,onChanged}:{connectionId:string;account:{user:string;host:string};onClose:()=>void;onChanged:()=>void}) {
 const [password,setPassword]=useState('');
 const [confirmation,setConfirmation]=useState('');
 const [confirmed,setConfirmed]=useState(false);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const running=useRef(false);
 const valid=/^[!-~]{12,128}$/.test(password)&&!/[\\']/.test(password)&&password===confirmation&&confirmed;
 function close(){if(!running.current){setPassword('');setConfirmation('');onClose();}}
 async function change(){
  if(!valid||running.current)return;
  running.current=true;setBusy(true);setError('');
  try {
   await invoke('database_change_account_password',{connectionId,user:account.user,host:account.host,password,confirmed});
   setPassword('');setConfirmation('');onChanged();
  } catch {setPassword('');setConfirmation('');setConfirmed(false);setError('Password change was not confirmed. Verify the account before retrying. Check permissions, authentication plugin and password policy.');}
  finally {running.current=false;setBusy(false);}
 }
 return <Dialog open title="Change database password" size="compact" onClose={close} footer={<><Button disabled={busy} onClick={close}>Cancel</Button><Button variant="primary" loading={busy} disabled={!valid} onClick={()=>void change()}>Change password</Button></>}>
  <form className="hex-create-account" autoComplete="off" onSubmit={e=>{e.preventDefault();void change();}}>
   <label>Account<Input readOnly value={`${account.user}@${account.host}`}/></label>
   <label>New password<Input type="password" autoComplete="new-password" value={password} maxLength={128} disabled={busy} onChange={e=>setPassword(e.target.value)}/></label>
   <label>Confirm password<Input type="password" autoComplete="new-password" value={confirmation} maxLength={128} disabled={busy} onChange={e=>setConfirmation(e.target.value)}/></label>
   <p>Use 12–128 printable ASCII characters without spaces, single quotes or backslashes. Existing saved credentials will not be updated. Use verified TLS for remote servers.</p>
   <label><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/> I confirm changing this account's password.</label>
   {confirmation&&password!==confirmation&&<p role="alert">Passwords do not match.</p>}
   {error&&<p role="alert">{error}</p>}
  </form>
 </Dialog>;
}
