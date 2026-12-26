import './create-account.css';
import { UserPlus } from 'lucide-react';
import { useRef, useState } from 'react';
import PasswordField from './PasswordField';
import { invoke } from '@tauri-apps/api/core';
import { Button, Checkbox, Dialog, Input, Select } from '../../components/ui';

export default function CreateAccount({connectionId,onClose,onCreated}:{connectionId:string;onClose:()=>void;onCreated:()=>void}) {
 const [user,setUser]=useState('');
 const [hostChoice,setHostChoice]=useState('localhost');
 const [customHost,setCustomHost]=useState('');
 const host=hostChoice==='custom'?customHost:hostChoice;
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
 return <Dialog open title="Create database user" size="compact" icon={<UserPlus/>} onClose={close} footer={<><Button disabled={busy} onClick={close}>Cancel</Button><Button variant="primary" loading={busy} disabled={!valid} onClick={()=>void create()}><UserPlus/>Create user</Button></>}>
  <form className="hex-create-account" autoComplete="off" onSubmit={e=>{e.preventDefault();void create();}}>
   <label>Username<Input autoFocus placeholder="Enter username" value={user} maxLength={16} disabled={busy} onChange={e=>setUser(e.target.value)}/></label>
   <div className="hex-account-field"><span>Allowed host</span><Select size="compact" label="Allowed host" value={hostChoice} disabled={busy} options={[{value:'localhost',label:'localhost — Local connections'},{value:'127.0.0.1',label:'127.0.0.1 — IPv4 loopback'},{value:'%',label:'% — Any host'},{value:'custom',label:'Custom host / IP address'}]} onChange={value=>{setHostChoice(value);setWildcard(false);}}/>
   {hostChoice==='custom'&&<Input aria-label="Custom allowed host" placeholder="e.g. 192.168.1.50" value={customHost} maxLength={60} disabled={busy} onChange={e=>{setCustomHost(e.target.value);setWildcard(false);}}/>}
   <p className="hex-account-hint">Where this user may connect from, not the database server address.</p></div>
   {broad&&<div className="hex-account-warning"><p>Wildcard hosts can allow connections from multiple client addresses.</p><Checkbox label="Confirm wildcard host access" checked={wildcard} disabled={busy} onChange={e=>setWildcard(e.target.checked)}/></div>}
   <PasswordField label="Password" value={password} disabled={busy} onChange={setPassword}/>
   <PasswordField label="Confirm password" value={confirmation} disabled={busy} onChange={setConfirmation}/>
   <p className="hex-account-hint">12–128 printable ASCII characters; no spaces, single quotes or backslashes.</p><p className="hex-account-hint"> No additional privileges are granted. Use verified TLS for remote servers.</p>
   {confirmation&&password!==confirmation&&<p role="alert">Passwords do not match.</p>}
   {error&&<p role="alert">{error}</p>}
  </form>
 </Dialog>;
}
