import { cn } from '../../lib/utils';
export function Separator({vertical=false,className}:{vertical?:boolean;className?:string}){return <div role="separator" aria-orientation={vertical?'vertical':'horizontal'} className={cn('shrink-0 bg-border',vertical?'w-px self-stretch':'h-px w-full',className)}/>;}
