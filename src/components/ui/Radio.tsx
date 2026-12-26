import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '../../lib/utils';
export const Radio = forwardRef<HTMLInputElement, Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'children'> & {children?: ReactNode}>(function Radio({children,className,...props},ref){
    return <label className="inline-flex items-center gap-2 text-xs"><input {...props} ref={ref} type="radio" className={cn('size-4 shrink-0 accent-primary',className)}/>{children}</label>;
});
