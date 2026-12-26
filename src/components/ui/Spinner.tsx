import { LoaderCircle } from 'lucide-react';
export function Spinner({label='Loading'}:{label?:string}) {
    return <span role="status" aria-label={label} className="hx-spinner"><LoaderCircle size={16} aria-hidden="true" className="hx-spinner-icon"/></span>;
}
