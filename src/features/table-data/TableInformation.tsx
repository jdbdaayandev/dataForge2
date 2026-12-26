import { useState } from 'react';
import { Table2, Database, HardDrive, Layers, ListTree, Calculator, Settings2, Activity, Info } from 'lucide-react';
import { Button } from '../../components/ui';
import { executeQuery, type QueryResult } from '../query/query.service';
import type { ObjectTab } from '../workspace/useWorkspace';
import { quoteTableIdentifier as q } from './table-data.service';
import { metadataValue } from './alter-table';
import './table-information.css';

export default function TableInformation({tab, result}: {tab: ObjectTab; result: QueryResult}) {
    const [exact, setExact] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    if (!result.rows[0]) return <p>No table statistics available.</p>;
    // Statistics are optional; retain strict metadata validation for schema mutations.
    const get = (name: string): string | null => {
        try { return metadataValue(result, result.rows[0], name); }
        catch { return null; }
    };
    const integer = (value: string | null) => value !== null && /^\d+$/.test(value) ? BigInt(value).toLocaleString() : 'Unavailable';
    const bytes = (value: string | null) => {
        if (value === null || !/^\d+$/.test(value)) return 'Unavailable';
        let n = Number(value); if (!Number.isFinite(n)) return 'Unavailable'; const units = ['B','KiB','MiB','GiB','TiB','PiB']; let i = 0;
        while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
        return `${n.toLocaleString(undefined,{maximumFractionDigits:2})} ${units[i]}`;
    };
    const data = get('DATA_LENGTH'), index = get('INDEX_LENGTH');
    const total = data !== null && index !== null && /^\d+$/.test(data) && /^\d+$/.test(index) ? (BigInt(data)+BigInt(index)).toString() : null;
    async function count() {
        setBusy(true); setError(''); setExact(null);
        try {
            const r = await executeQuery({connectionId:tab.connectionId,database:tab.database,sql:`SELECT COUNT(*) AS exact_count FROM ${q(tab.database)}.${q(tab.name)}`,timeoutSeconds:300});
            const v = r.rows[0] && metadataValue(r,r.rows[0],'exact_count');
            if (!v || !/^\d+$/.test(v)) throw new Error('Exact count unavailable.');
            setExact(v);
        } catch(e) { setError(String(e)); } finally { setBusy(false); }
    }
    const cards = [
        {label:'Estimated records', value:integer(get('TABLE_ROWS')), Icon:Layers},
        {label:'Allocated storage', value:bytes(total), Icon:HardDrive},
        {label:'Data size', value:bytes(data), Icon:Database},
        {label:'Index size', value:bytes(index), Icon:ListTree},
    ];
    const properties = [['Engine',get('ENGINE')],['Row format',get('ROW_FORMAT')],['Columns',integer(get('COLUMN_COUNT'))],['Indexes',integer(get('INDEX_COUNT'))],['Character set',get('TABLE_COLLATION')?.split('_')[0]],['Collation',get('TABLE_COLLATION')]];
    const storage = [['Next auto increment',integer(get('AUTO_INCREMENT'))],['Average row size',bytes(get('AVG_ROW_LENGTH'))],['Free space',bytes(get('DATA_FREE'))],['Created',get('CREATE_TIME')],['Last updated',get('UPDATE_TIME')],['Comment',get('TABLE_COMMENT')]];
    const share = total && BigInt(total) > BigInt(0) && data !== null ? Number(BigInt(data)*BigInt(1000)/BigInt(total))/10 : null;
    const groups = [{title:'Table properties', Icon:Settings2, details:properties},{title:'Storage details', Icon:Activity, details:storage}];
    return <section className="df-table-information">
        <header className="df-ti-header">
            <span className="df-ti-table-icon"><Table2 size={23} aria-hidden="true" /></span>
            <div><h3>{tab.name}</h3><p>{[get('ENGINE'),get('TABLE_COLLATION')?.split('_')[0],get('ROW_FORMAT')].filter(Boolean).join(' · ') || 'Table overview'}</p></div>
        </header>
        <div className="df-table-info-cards">{cards.map(({label,value,Icon})=><div key={label}><span className="df-ti-card-label">{label}<Icon size={16} aria-hidden="true" /></span><strong>{value}</strong></div>)}</div>
        <div className="df-table-info-count">
            <div aria-live="polite"><span className="df-ti-muted">Exact record count</span><strong>{exact !== null ? integer(exact) : 'Not calculated'}</strong><small>May take time on large tables.</small></div>
            <Button size="compact" variant="outline" loading={busy} onClick={()=>void count()}><Calculator size={14} aria-hidden="true" />{busy?'Counting…':'Get exact count'}</Button>
        </div>
        {error && <p className="df-ti-error" role="alert">{error}</p>}
        <section className="df-ti-panel">
            <h4><HardDrive size={15} aria-hidden="true" />Storage distribution</h4>
            {share !== null ? <><div className="df-ti-storage-bar" role="img" aria-label={`Data ${share.toFixed(1)}%, indexes ${(100-share).toFixed(1)}%`}><span style={{width:`${share}%`}}/><span style={{width:`${100-share}%`}}/></div><div className="df-ti-legend"><span><i/>Data · {share.toFixed(1)}% · {bytes(data)}</span><span><i/>Indexes · {(100-share).toFixed(1)}% · {bytes(index)}</span></div></> : <p className="df-ti-muted">{total === '0' ? 'No allocated storage reported.' : 'Storage distribution unavailable.'}</p>}
        </section>
        <div className="df-ti-groups">{groups.map(({title,Icon,details})=><section className="df-ti-panel" key={title}><h4><Icon size={15} aria-hidden="true" />{title}</h4><dl>{details.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value || '—'}</dd></div>)}</dl></section>)}</div>
        <p className="df-ti-note"><Info size={14} aria-hidden="true" />Storage statistics are engine estimates. Data free may refer to shared tablespace capacity.</p>
    </section>;
}
