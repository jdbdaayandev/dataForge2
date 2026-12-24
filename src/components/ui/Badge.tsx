import { type HTMLAttributes } from 'react';
import { cn } from '../../lib/utils';
export function Badge({className,...props}:HTMLAttributes<HTMLSpanElement>){return <span className={cn('inline-flex items-center rounded-sm bg-secondary px-1.5 py-0.5 text-[10px] text-foreground',className)} {...props}/>;}
