import { useId } from 'react';
import { PasswordInput } from '../../components/ui/PasswordInput';

export default function PasswordField({label,value,disabled,onChange}:{label:string;value:string;disabled:boolean;onChange:(value:string)=>void}) {
 const id=useId();
 return <div className="hex-account-field">
  <label htmlFor={id}>{label}</label>
  <PasswordInput id={id} autoComplete="new-password" value={value} maxLength={128} disabled={disabled} onChange={e=>onChange(e.target.value)}/>
 </div>;
}
