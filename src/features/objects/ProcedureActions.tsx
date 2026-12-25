import { useState, useRef } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { Button } from '../../components/ui';
import type { ObjectDefinition } from './object.service';
import type { ObjectTab } from '../workspace/useWorkspace';
export default function ProcedureActions({tab,definition,onDone}: {tab:ObjectTab;definition:ObjectDefinition;onDone:()=>void}) {
    const [action,setAction]=useState<'create'|'alter'|'drop'|null>(null);
    const [name,setName]=useState(''); const [comment,setComment]=useState('');
    const [confirmed,setConfirmed]=useState(false); const [busy,setBusy]=useState(false); const [message,setMessage]=useState('');
    const lock=useRef(false);
    const quote=(v:string)=>'`'+v.replace(/`/g,'``')+'`';
    const target=quote(tab.database)+'.'+quote(name);
    const valid=!!name.trim() && Array.from(name).length<=64 && !/[\x00-\x1f\x7f-\x9f]/.test(name) && new TextEncoder().encode(comment).length<=64 && !/[\\'\x00-\x1f\x7f-\x9f]/.test(comment);
    const preview=action==='create'?`CREATE PROCEDURE ${target}() COMMENT '${comment}' SELECT 1`:action==='alter'?`ALTER PROCEDURE ${target} COMMENT '${comment}'`:`DROP PROCEDURE ${target}`;
    function start(value:'create'|'alter'|'drop'){setAction(value);setName(value==='create'?'':tab.name);setComment('');setConfirmed(false);setMessage('');}
    async function apply(){if(!action||!valid||!confirmed||lock.current)return;lock.current=true;setBusy(true);setMessage('');try{await invoke('database_procedure_change',{input:{connectionId:tab.connectionId,database:tab.database,name,action,comment,expectedDdl:action==='create'?null:definition.ddl,preview}});setAction(null);onDone();}catch(e){setMessage(String(e));setConfirmed(false);}finally{lock.current=false;setBusy(false);}}
    return <div className="hx-procedure-actions"><div className="hx-procedure-toolbar"><Button size="compact" disabled={busy} onClick={()=>start('create')}>New Procedure</Button><Button size="compact" disabled={busy} onClick={()=>start('alter')}>Edit Comment</Button><Button size="compact" disabled={busy} onClick={()=>start('drop')}>Drop Procedure</Button></div>{action&&<div className="hx-procedure-form"><strong>{action==='create'?'Create procedure':action==='alter'?'Modify procedure comment':'Drop procedure'}</strong><label>Name <input value={name} disabled={busy||action!=='create'} onChange={e=>{setName(e.target.value);setConfirmed(false);}}/></label>{action!=='drop'&&<label>Comment <input value={comment} disabled={busy} onChange={e=>{setComment(e.target.value);setConfirmed(false);}}/></label>}<pre>{preview}</pre><p>{action==='create'?'Creates a starter procedure with SELECT 1.':action==='drop'?'Permanently removes this procedure.':'Changes the comment only; the procedure body is preserved.'} DDL cannot be rolled back.</p><label><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/> Confirm SQL execution</label><div><Button size="compact" disabled={busy} onClick={()=>setAction(null)}>Cancel</Button> <Button size="compact" disabled={busy||!valid||!confirmed} onClick={()=>void apply()}>{busy?'Executing…':'Apply'}</Button></div>{message&&<p role="alert">{message}</p>}</div>}</div>;
}
