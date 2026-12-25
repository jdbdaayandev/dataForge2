import { useEffect, useState } from 'react';
import { Copy, Check } from 'lucide-react';
import { getVersion } from '@tauri-apps/api/app';
import BrandLogo from './BrandLogo';
import { Button } from './ui';
import './about-dataforge.css';

export default function AboutDataForge() {
    const [version, setVersion] = useState('2.0.0');
    const [status, setStatus] = useState('');
    const copyright = 'Copyright © 2026 JDBD. All rights reserved.';
    useEffect(() => {
        let active = true;
        void getVersion().then(value => { if (active) setVersion(value); }).catch(() => {});
        return () => { active = false; };
    }, []);
    async function copyDetails() {
        try {
            await navigator.clipboard.writeText(['DataForge — Database Management Studio', `Version ${version}`, copyright].join('\n'));
            setStatus('Copied');
        } catch { setStatus('Unable to copy details.'); }
    }
    return <section className="df-about" aria-label="DataForge product information">
        <div className="df-about-hero">
            <BrandLogo size={68}/>
            <div><div className="df-about-name">DataForge</div><div className="df-about-subtitle">Database Management Studio</div><span className="df-about-version">Version {version}</span></div>
        </div>
        <p className="df-about-description">A desktop workspace for SQL development and data management.</p>
        <div className="df-about-footer"><span>{copyright}</span><Button variant="outline" onClick={() => void copyDetails()}>{status === 'Copied' ? <Check size={14}/> : <Copy size={14}/>} Copy details</Button></div>
        <div className="df-about-legal">
            <details>
                <summary>Terms of Use</summary>
                <p>Use DataForge only with databases and systems you are authorized to access. You are responsible for your queries, database changes and backups. Use of the application is subject to any applicable license agreement.</p>
                <p>To the extent permitted by applicable law, the application is provided as is, without warranties. Nothing in this notice limits rights that cannot lawfully be excluded.</p>
            </details>
            <details>
                <summary>Third-party notices</summary>
                <p>DataForge incorporates third-party software. Those components remain subject to their respective licenses. This copyright notice does not replace or restrict rights granted by those licenses.</p>
            </details>
        </div>
        <div className="df-about-status" role="status">{status}</div>
    </section>;
}
