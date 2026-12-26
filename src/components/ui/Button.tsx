import './controls.css';
import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from '../../lib/utils';
export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'default'|'primary'|'outline'|'ghost'|'danger'; size?: 'sm'|'md'|'icon'|'default'|'compact'; loading?: boolean };
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({variant='default',size='md',className,type='button',loading=false,disabled,children,...props},ref){
 return <button {...props} ref={ref} type={type} data-variant={variant} data-size={size} className={cn('df-button',className)} disabled={disabled || loading} aria-busy={loading || props['aria-busy']}>
 {loading && <svg className="df-button-spinner" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" opacity=".25"/><path d="M12 3a9 9 0 0 1 9 9" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>}{children}</button>;
});
