import { useEffect, useState } from 'react';
import { ShieldCheck, KeyRound } from 'lucide-react';
import { loadLicenseStatus, loadDeviceIdentity, type LicenseStatus, type DeviceIdentity } from './licensing.service';
import { Button, Dialog, Input } from '../../components/ui';
import './license-dialog.css';

export default function LicenseDialog({onClose}: {onClose: () => void}) {
  const [status, setStatus] = useState<LicenseStatus>();
  const [device, setDevice] = useState<DeviceIdentity>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [key, setKey] = useState('');
  useEffect(() => {
    let live = true;
    setLoading(true); setError(''); setStatus(undefined); setDevice(undefined);
    void Promise.all([loadLicenseStatus(), loadDeviceIdentity()]).then(([s,d]) => { if (live) { setStatus(s); setDevice(d); } }).catch(() => { if (live) setError('Unable to load license or device identity. Retry or check credential storage.'); }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [attempt]);
  return <Dialog open onClose={onClose} title="License Management" icon={<ShieldCheck size={17}/>} size="compact" footer={<Button variant="outline" onClick={onClose}>Close</Button>}>
    <section className="hex-license-body">
      <div className="hex-license-hero"><KeyRound size={26}/><div><strong>Hexora {status ? status.plan[0].toUpperCase()+status.plan.slice(1) : ''}</strong><p>{loading ? 'Loading license…' : status ? 'Not activated · Development build' : 'License status unavailable'}</p></div></div>
      <dl><dt>Subscription</dt><dd>{status ? 'No paid subscription' : 'Unavailable'}</dd><dt>Feature enforcement</dt><dd>{status ? (status.enforcementEnabled ? 'Enabled' : 'Disabled during development') : 'Unavailable'}</dd><dt>Device ID</dt><dd className="hex-license-id">{device?.deviceId ?? 'Unavailable'}</dd></dl>
      <label htmlFor="hex-license-key">Activation key</label>
      <Input id="hex-license-key" type="password" value={key} onChange={e => setKey(e.target.value)} maxLength={128} autoComplete="off" spellCheck={false} placeholder="HXRA-…" />
      <p className="hex-license-note">Online activation is not available in this build. Keys are not submitted or stored. Do not enter a real customer key yet.</p>
      {error && <p role="alert" className="hex-license-error">{error}</p>}
      <div className="hex-license-actions"><Button variant="outline" loading={loading} onClick={() => setAttempt(n => n+1)}>Refresh status</Button><Button variant="primary" disabled>Activate License</Button></div>
    </section>
  </Dialog>;
}
