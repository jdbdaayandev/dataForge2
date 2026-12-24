import { forwardRef, type SelectHTMLAttributes } from 'react';
import { cn } from '../../lib/utils';
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select({className,...props},ref){return <select ref={ref} className={cn('h-8 w-full rounded-sm border border-solid border-input bg-background px-2 text-xs text-foreground disabled:opacity-50',className)} {...props}/>;});
