import { useEffect, useRef, useState } from 'react';
import { Database, Eye, EyeOff, Plug, CheckCircle2 } from 'lucide-react';
import { Button, Dialog, Input } from '../../components/ui';
import { database, databaseCredentials, type MysqlConnectionInput } from '../../services/database';
import type { Connection } from './connectionStore';
import { ConnectionCheckbox, ConnectionSelect } from './ConnectionControls';
import './connection-dialog.css';

type Props = { initial?: Connection; onClose: () => void; onSave: (item: Connection) => void };
export default function ConnectionDialog({ initial, onClose, onSave }: Props) {
  const [id] = useState(() => initial?.id ?? crypto.randomUUID());
  const [name, setName] = useState(initial?.name ?? '');
  const [host, setHost] = useState(initial?.host ?? 'localhost');
  const [port, setPort] = useState(String(initial?.port ?? 3306));
  const [username, setUsername] = useState(initial?.username ?? 'root');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [savePassword, setSavePassword] = useState(false);
  const [hasPassword, setHasPassword] = useState(false);
  const [replace, setReplace] = useState(false);
  const [tlsMode, setTlsMode] = useState<MysqlConnectionInput['tlsMode']>(initial?.tlsMode ?? 'verifyIdentity');
  const [timeout, setTimeout] = useState(String(initial?.timeoutSeconds ?? 10));
  const [loading, setLoading] = useState(!!initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState('');
  const lock = useRef(false);
  useEffect(() => {
    if (!initial) return;
    let live = true;
    databaseCredentials.exists(id).then(exists => { if (live) { setHasPassword(exists); setSavePassword(exists); } }).catch(() => { if (live) setError('Unable to check saved credentials. Close and reopen this dialog.'); }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [id, initial]);
  const changedIdentity = !!initial && (host.trim() !== initial.host || Number(port) !== initial.port || username.trim() !== initial.username);
  useEffect(() => { setResult(''); setError(''); }, [host, port, username, password, tlsMode, timeout, replace, savePassword]);
  const close = () => { if (!lock.current) onClose(); };
  async function testConnection() {
    if (lock.current || loading) return;
    setError(''); setResult('');
    const p = Number(port), t = Number(timeout);
    if (!host.trim() || !username.trim() || !Number.isInteger(p) || p < 1 || p > 65535 || !Number.isInteger(t) || t < 1 || t > 60) {
      setError('Enter valid host, port, username and timeout.'); return;
    }
    const useSaved = hasPassword && !replace && !changedIdentity && savePassword;
    lock.current = true; setTesting(true);
    try {
      const input = { host: host.trim(), port: p, username: username.trim(), password, tlsMode, timeoutSeconds: t };
      const info = useSaved ? await database.probeSavedMysql(input, id) : await database.probeMysql(input);
      setResult(`Connection successful · ${info.version} · ${info.latencyMs} ms`);
    } catch (e) { setError(typeof e === 'string' ? e : 'Connection test failed.'); }
    finally { lock.current = false; setTesting(false); }
  }
  async function submit() {
    if (lock.current || loading) return;
    setError('');
    const p = Number(port), t = Number(timeout);
    if (!name.trim() || !host.trim() || !username.trim() || !Number.isInteger(p) || p < 1 || p > 65535 || !Number.isInteger(t) || t < 1 || t > 60) { setError('Enter valid connection details.'); return; }
    if (savePassword && hasPassword && changedIdentity && !replace) { setError('Enter a replacement password or disable saved password for the changed server/account.'); return; }
    lock.current = true; setBusy(true);
    try {
      // Recheck before writing; do not silently delete credentials if lookup fails.
      const exists = await databaseCredentials.exists(id);
      if (savePassword && (!exists || replace)) await databaseCredentials.save(id, password);
      else if (!savePassword && exists) await databaseCredentials.remove(id);
      onSave({ id, name:name.trim(), host:host.trim(), port:p, username:username.trim(), tlsMode, timeoutSeconds:t });
    } catch {
      setError('Unable to save the connection. Credential changes may already have been applied; retry or check Windows Credential Manager.');
    } finally { lock.current = false; setBusy(false); }
  }
  return <Dialog open title={initial ? 'Edit connection' : 'New connection'} onClose={close}>
    <form className="df-connection-form" onSubmit={e => { e.preventDefault(); void submit(); }}>
      <div className="df-connection-heading"><Database size={24}/><div><strong>MySQL / MariaDB</strong><small>Connection settings</small></div></div>
      <fieldset disabled={busy || testing || loading} className="df-connection-fields">
        <label htmlFor="df-connection-name">Connection name</label><Input id="df-connection-name" autoFocus required value={name} onChange={e=>setName(e.target.value)} placeholder="Local MySQL"/>
        <label htmlFor="df-connection-host">Host</label><Input id="df-connection-host" required value={host} onChange={e=>setHost(e.target.value)}/>
        <label htmlFor="df-connection-port">Port</label><Input id="df-connection-port" type="number" required min={1} max={65535} value={port} onChange={e=>setPort(e.target.value)}/>
        <label htmlFor="df-connection-user">Username</label><Input id="df-connection-user" required value={username} onChange={e=>setUsername(e.target.value)}/>
        <label htmlFor="df-connection-password">Password</label><div className="df-password-row"><Input id="df-connection-password" type={show?'text':'password'} autoComplete="off" disabled={hasPassword && savePassword && !replace && !changedIdentity} value={password} placeholder={hasPassword && savePassword && !replace && !changedIdentity ? 'Saved in Windows' : 'Enter password'} onChange={e=>setPassword(e.target.value)}/><Button size="icon" variant="ghost" aria-label={show?'Hide password':'Show password'} aria-pressed={show} onClick={()=>setShow(v=>!v)}>{show?<EyeOff size={15}/>:<Eye size={15}/>}</Button></div>
        <div className="df-connection-wide"><ConnectionCheckbox checked={savePassword} onChange={checked=>{setSavePassword(checked);setShow(false);}} label="Save password securely"/></div>
        {hasPassword && savePassword && <div className="df-connection-wide"><ConnectionCheckbox checked={replace} onChange={checked=>{setReplace(checked);setPassword('');}} label="Replace saved password"/></div>}
        <div className="df-connection-section">Security and advanced settings</div>
        <label htmlFor="df-connection-tls">TLS mode</label><ConnectionSelect id="df-connection-tls" value={tlsMode} disabled={busy || testing || loading} onChange={setTlsMode} options={[{value:'verifyIdentity',label:'Verify identity (recommended)'},{value:'required',label:'Required (no identity verification)'},{value:'disabled',label:'Disabled (unencrypted)'}]}/>
        <label htmlFor="df-connection-timeout">Timeout (seconds)</label><Input id="df-connection-timeout" type="number" min={1} max={60} required value={timeout} onChange={e=>setTimeout(e.target.value)}/>
      </fieldset>
      {tlsMode !== 'verifyIdentity' && <p className="df-connection-error">{tlsMode === 'disabled' ? 'Traffic is not encrypted. Use only on trusted local connections.' : 'Encryption without server identity verification does not prevent impersonation.'}</p>}
      <p className="df-connection-note">Passwords are stored only in Windows Credential Manager when enabled. Testing does not save credentials or keep a connection open.</p>
      {result && <p role="status" className="df-connection-success"><CheckCircle2 size={15}/>{result}</p>}
      {error && <p role="alert" className="df-connection-error">{error}</p>}
      <div className="df-connection-actions"><Button type="button" className="df-test-connection" variant="outline" disabled={busy || testing || loading} onClick={()=>void testConnection()}><Plug size={14}/>{testing?'Testing…':'Test Connection'}</Button><Button variant="outline" disabled={busy || testing} onClick={close}>Cancel</Button><Button type="submit" variant="primary" disabled={busy || testing || loading}>{busy?'Saving…':loading?'Loading…':'Save'}</Button></div>
    </form>
  </Dialog>;
}
