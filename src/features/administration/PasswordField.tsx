import { useId, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Input, IconButton } from '../../components/ui';

export default function PasswordField({label,value,disabled,onChange}:{label:string;value:string;disabled:boolean;onChange:(value:string)=>void}) {
 const id=useId();
 const [visible,setVisible]=useState(false);
 return <div className="hex-account-field">
  <label htmlFor={id}>{label}</label>
  <div className="hex-account-password">
   <Input id={id} type={visible&&!disabled?'text':'password'} autoComplete="new-password" value={value} maxLength={128} disabled={disabled} onChange={e=>onChange(e.target.value)}/>
   <IconButton label={visible?'Hide password':'Show password'} aria-pressed={visible} disabled={disabled} onClick={()=>setVisible(v=>!v)}>{visible?<EyeOff/>:<Eye/>}</IconButton>
  </div>
 </div>;
}
