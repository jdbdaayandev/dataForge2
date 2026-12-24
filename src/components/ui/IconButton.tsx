import { forwardRef } from 'react';
import { Button, type ButtonProps } from './Button';
export const IconButton = forwardRef<HTMLButtonElement, Omit<ButtonProps,'size'> & {label:string}>(function IconButton({label,variant='ghost',...props},ref){return <Button {...props} ref={ref} variant={variant} size="icon" aria-label={label} title={label}/>;});
