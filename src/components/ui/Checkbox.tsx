import { forwardRef, type InputHTMLAttributes } from 'react';
import { cn } from '../../lib/utils';
export const Checkbox = forwardRef<HTMLInputElement, Omit<InputHTMLAttributes<HTMLInputElement>,'type'> & {label?:string}>(function Checkbox({label,className,...props},ref){return <label className="inline-flex items-center gap-2 text-xs"><input {...props} ref={ref} type="checkbox" className={cn('size-4 shrink-0 accent-primary',className)}/>{label}</label>;});
