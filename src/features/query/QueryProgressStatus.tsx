import { useEffect, useState } from 'react';
import type { QueryProgress } from './query.service';

type Props = { startedAt?: number; progress?: QueryProgress; cancelling?: boolean; notice?: string };
export default function QueryProgressStatus({ startedAt, progress, cancelling, notice }: Props) {
    const [now, setNow] = useState(() => performance.now());
    useEffect(() => {
        setNow(performance.now());
        const timer = window.setInterval(() => setNow(performance.now()), 250);
        return () => window.clearInterval(timer);
    }, [startedAt]);
    const elapsed = Math.max(0, now - (startedAt ?? now));
    const speed = progress && progress.elapsedMs > 0 ? Math.round(progress.received * 1000 / progress.elapsedMs) : null;
    return <div className="df-result-summary" aria-label="Query progress">
        <span role="status">{cancelling ? 'Stopping query…' : progress ? 'Receiving results…' : 'Executing SQL…'}</span>
        {' · '}<span>{(elapsed / 1000).toFixed(2)}s elapsed</span>
        {progress && <>{' · '}{progress.received.toLocaleString()} received{' · '}{speed?.toLocaleString() ?? '—'} rows/s avg{' · '}Preview: {progress.preview.rows.length.toLocaleString()} rows</>}
        {notice && <div role="alert">{notice}</div>}
    </div>;
}
