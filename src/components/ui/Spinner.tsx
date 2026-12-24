import { LoaderCircle } from 'lucide-react';
export function Spinner({label='Loading'}:{label?:string}){return <span role="status" aria-label={label} className="inline-flex"><LoaderCircle aria-hidden="true" className="size-4 animate-spin text-primary"/></span>;}
