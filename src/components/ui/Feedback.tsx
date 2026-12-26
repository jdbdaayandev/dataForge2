import type { ReactNode } from 'react';
import { CircleCheck, CircleX, Info, TriangleAlert, Database, LoaderCircle } from 'lucide-react';
export type FeedbackTone = 'success' | 'error' | 'warning' | 'info';
const icons = {success: CircleCheck, error: CircleX, warning: TriangleAlert, info: Info};
export function Feedback({tone='info', children}: {tone?: FeedbackTone; children: ReactNode}) {
    const Icon = icons[tone];
    return <div className="hx-feedback" data-tone={tone} role={tone==='error'?'alert':'status'}><Icon size={16} aria-hidden="true"/><div>{children}</div></div>;
}
export function EmptyState({title, description, loading=false}: {title:string; description?:string; loading?:boolean}) {
    const Icon = loading ? LoaderCircle : Database;
    return <div className="hx-empty-state" role="status" aria-busy={loading}><Icon size={24} aria-hidden="true" className={loading?'hx-spinner-icon':undefined}/><strong>{title}</strong>{description && <span>{description}</span>}</div>;
}
