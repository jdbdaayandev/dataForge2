import './controls.css';
import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from '../../lib/utils';
export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'default'|'primary'|'outline'|'ghost'|'danger'; size?: 'sm'|'md'|'icon'|'default'|'compact' };
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({variant='default',size='md',className,type='button',...props},ref){

 return <button ref={ref} type={type} data-variant={variant} data-size={size} className={cn("df-button",className)} {...props}/>;
});
