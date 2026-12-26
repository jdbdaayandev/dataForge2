import { forwardRef, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Input, type InputProps } from './Input';
import { IconButton } from './IconButton';
import './password-input.css';

export type PasswordInputProps = Omit<InputProps, 'type'>;

export const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(
 function PasswordInput({disabled, ...props}, ref) {
  const [visible, setVisible] = useState(false);
  const revealed = visible && !disabled;
  return <div className="df-password-input">
   <Input {...props} ref={ref} disabled={disabled} type={revealed ? 'text' : 'password'} />
   <IconButton type="button" label={revealed ? 'Hide password' : 'Show password'} aria-pressed={revealed} disabled={disabled} onClick={() => setVisible(value => !value)}>
    {revealed ? <EyeOff aria-hidden="true"/> : <Eye aria-hidden="true"/>}
   </IconButton>
  </div>;
 }
);
