import type { ReactNode } from 'react';
import { Button } from './Button';
import { CircleCheck, CircleX, Info, TriangleAlert, Database, LoaderCircle, Unplug, RefreshCw } from 'lucide-react';
export type FeedbackTone = 'success' | 'error' | 'warning' | 'info';
const icons = {success: CircleCheck, error: CircleX, warning: TriangleAlert, info: Info};
export function Feedback({tone='info', children}: {tone?: FeedbackTone; children: ReactNode}) {
    const Icon = icons[tone];
    return <div className="hx-feedback" data-tone={tone} role={tone==='error'?'alert':'status'}><Icon size={16} aria-hidden="true"/><div>{children}</div></div>;
}
export function EmptyState({title, description, loading=false, tone='info', action, onRetry}: {title:string; description?:string; loading?:boolean; tone?: 'info' | 'error' | 'disconnected'; action?:ReactNode; onRetry?:()=>void}) {
    const Icon = loading ? LoaderCircle : tone === 'error' ? CircleX : tone === 'disconnected' ? Unplug : Database;
    return <div className="hx-empty-state" data-tone={tone} aria-busy={loading}>
        <div className="hx-state-message" role={tone === 'error' && !loading ? 'alert' : 'status'}>
            <Icon size={24} aria-hidden="true" className={loading?'hx-spinner-icon':undefined}/><strong>{title}</strong>{description && <span>{description}</span>}
        </div>
        {!loading && (action ?? (onRetry && <Button size="compact" variant="outline" onClick={onRetry}><RefreshCw size={13} aria-hidden="true"/>Retry</Button>))}
    </div>;
}
