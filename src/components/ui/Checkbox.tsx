import "./controls.css";
import { forwardRef, type InputHTMLAttributes } from 'react';
import { cn } from '../../lib/utils';
export const Checkbox = forwardRef<HTMLInputElement, Omit<InputHTMLAttributes<HTMLInputElement>,'type'|'size'> & {label?:string;size?:number|'default'|'compact'}>(function Checkbox({label,className,size,...props},ref){return <label className={cn("df-checkbox-label inline-flex items-center",size==='compact'?"gap-1 text-[11px]":"gap-2 text-xs")}><input {...props} ref={ref} type="checkbox" data-size={size==='compact'?'compact':undefined} size={typeof size==='number'?size:undefined} className={cn(size==='compact'?'size-3 shrink-0 accent-primary':'size-4 shrink-0 accent-primary',className)}/>{label}</label>;});
