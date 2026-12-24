import { Dialog } from './Dialog';
import { Button } from './Button';
export function ConfirmDialog({open,onClose,onConfirm,title,message,danger=false,busy=false}:{open:boolean;onClose:()=>void;onConfirm:()=>void;title:string;message:string;danger?:boolean;busy?:boolean}){return <Dialog open={open} onClose={()=>{if(!busy)onClose();}} title={title} footer={<><Button variant="outline" disabled={busy} onClick={onClose}>Cancel</Button><Button variant={danger?'danger':'primary'} disabled={busy} onClick={onConfirm}>Confirm</Button></>}><p className="m-0 text-xs">{message}</p></Dialog>;}
