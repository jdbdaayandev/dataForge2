import { useState } from 'react';
import { Database } from 'lucide-react';
import { Button, Dialog, Input } from '../../components/ui';
import type { Connection } from './connectionStore';
import './connection-dialog.css';

export default function ConnectionDialog({initial,onClose,onSave}:{initial?:Connection;onClose:()=>void;onSave:(item:Connection)=>void}) {
  const [name,setName] = useState(initial?.name ?? '');
  const [host,setHost] = useState(initial?.host ?? 'localhost');
  const [port,setPort] = useState(String(initial?.port ?? 3306));
  const [username,setUsername] = useState(initial?.username ?? 'root');
  const [error,setError] = useState('');
  return <Dialog open title={initial?'Edit connection':'New connection'} onClose={onClose}>
    <form className="df-connection-form" onSubmit={event => {
      event.preventDefault(); setError('');
      const value = Number(port);
      if (!name.trim() || !host.trim() || !username.trim() || !Number.isInteger(value) || value < 1 || value > 65535) { setError('Enter valid connection details.'); return; }
      try { onSave({id:initial?.id ?? crypto.randomUUID(),name:name.trim(),host:host.trim(),port:value,username:username.trim()}); } catch(err) { setError(String(err)); }
    }}>
      <div className="df-connection-heading"><Database size={24}/><div><strong>MySQL</strong><small>Connection settings</small></div></div>
      <div className="df-connection-fields">
        <label htmlFor="df-connection-name">Connection name</label><Input id="df-connection-name" autoFocus required value={name} onChange={e=>setName(e.target.value)} placeholder="Local MySQL"/>
        <label htmlFor="df-connection-host">Host</label><Input id="df-connection-host" required value={host} onChange={e=>setHost(e.target.value)}/>
        <label htmlFor="df-connection-port">Port</label><Input id="df-connection-port" type="number" required min={1} max={65535} value={port} onChange={e=>setPort(e.target.value)}/>
        <label htmlFor="df-connection-user">Username</label><Input id="df-connection-user" required value={username} onChange={e=>setUsername(e.target.value)}/>
      </div>
      <p className="df-connection-note">Live connection testing and password storage will be available with the Rust backend.</p>
      {error && <p role="alert" className="df-connection-error">{error}</p>}
      <div className="df-connection-actions"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" variant="primary">Save</Button></div>
    </form>
  </Dialog>;
}
