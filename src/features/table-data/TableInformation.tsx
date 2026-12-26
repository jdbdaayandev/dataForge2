import { useState } from 'react';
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
    const cards = [['Estimated rows',integer(get('TABLE_ROWS'))],['Total allocated size',bytes(total)],['Data size',bytes(data)],['Index size',bytes(index)]];
    const details = [['Engine',get('ENGINE')],['Character set',get('TABLE_COLLATION')?.split('_')[0]],['Collation',get('TABLE_COLLATION')],['Columns',integer(get('COLUMN_COUNT'))],['Indexes',integer(get('INDEX_COUNT'))],['Row format',get('ROW_FORMAT')],['Next auto increment',integer(get('AUTO_INCREMENT'))],['Average row size',bytes(get('AVG_ROW_LENGTH'))],['Data free',bytes(get('DATA_FREE'))],['Created',get('CREATE_TIME')],['Updated',get('UPDATE_TIME')],['Comment',get('TABLE_COMMENT')]];
    return <section className="df-table-information">
        <h3>{tab.name}</h3>
        <div className="df-table-info-cards">{cards.map(([label,value])=><div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
        <div className="df-table-info-count"><Button size="compact" variant="ghost" disabled={busy} onClick={()=>void count()}>{busy?'Counting…':'Get exact row count'}</Button><span>{exact !== null ? integer(exact) : 'May take time on large tables.'}</span></div>
        {error && <p role="alert">{error}</p>}
        <dl>{details.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value || '—'}</dd></div>)}</dl>
        <p>Storage statistics are engine estimates. Data free may refer to shared tablespace capacity.</p>
    </section>;
}
