import './controls.css';
import { forwardRef, type InputHTMLAttributes } from 'react';
import { cn } from '../../lib/utils';
export type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> & { size?: number | 'default' | 'compact' };
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({className,size,...props},ref){return <input ref={ref} data-size={size==='compact'?'compact':undefined} size={typeof size==='number'?size:undefined} className={cn('df-input',className)} {...props}/>;});
