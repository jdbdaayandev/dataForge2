import { useEffect, useRef, useState } from 'react';
import { Button, Dialog, Input, SearchableSelect } from '../../components/ui';
import { executeQuery, type QueryCell } from '../query/query.service';
import { databaseSql, type DatabaseAction } from './database-ddl';
import { databaseHasPendingWork } from '../table-data/table-drafts';
const cell = (c: QueryCell | undefined) => c?.kind === 'text' ? c.value : '';
export function DatabaseDialog({action, connectionId, initialName = '', onClose, onDone}: {action: DatabaseAction; connectionId:string; initialName?:string; onClose:()=>void; onDone:()=>void}) {
    const [name,setName] = useState(initialName);
    const [charset,setCharset] = useState('');
    const [collation,setCollation] = useState('');
    const [choices,setChoices] = useState<{charset:string;collation:string}[]>([]);
    const [confirmation,setConfirmation] = useState('');
    const [loading,setLoading] = useState(action !== 'drop');
    const [busy,setBusy] = useState(false);
    const [error,setError] = useState('');
    const [uncertain,setUncertain] = useState(false);
    const lock = useRef(false);
    useEffect(()=>{
        if(action === 'drop') return;
        let active = true;
        const input = {connectionId,database:null,timeoutSeconds:60};
        void (async()=>{
            try {
                const result = await executeQuery({...input,sql:'SHOW COLLATION'});
                const options = result.rows.map(r=>({collation:cell(r[0]),charset:cell(r[1])})).filter(r=>r.charset && r.collation);
                if (!options.length || result.truncated) throw new Error('Unable to retrieve complete collation metadata.');
                let cs = '', co = '';
                if(action === 'alter') {
                    const hex = Array.from(new TextEncoder().encode(initialName), b=>b.toString(16).padStart(2,'0')).join('');
                    const current = await executeQuery({...input,sql:`SELECT DEFAULT_CHARACTER_SET_NAME, DEFAULT_COLLATION_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = CONVERT(X'${hex}' USING utf8mb4)`});
                    cs=cell(current.rows[0]?.[0]); co=cell(current.rows[0]?.[1]);
                    if(!options.some(o=>o.charset===cs && o.collation===co)) throw new Error('Unable to verify current database defaults.');
                } else cs=options.some(o=>o.charset==='utf8mb4')?'utf8mb4':options[0].charset;
                if(active){setChoices(options);setCharset(cs);setCollation(co);}
            } catch(e){if(active)setError(String(e));} finally{if(active)setLoading(false);}
        })();
        return ()=>{active=false;};
    },[action,connectionId,initialName]);
    let sql = ''; try {sql=databaseSql(action,name,charset,collation);} catch { /* invalid form */ }
    const submit=async()=>{
        if(lock.current || loading || uncertain || !sql || (action==='drop' && confirmation!==name)) return;
        if(action==='drop' && databaseHasPendingWork(connectionId,name)){setError('Save or discard pending table changes before dropping this database.');return;}
        lock.current=true;setBusy(true);setError('');
        try {await executeQuery({connectionId,database:null,sql,timeoutSeconds:60});onDone();}
        catch(e){setError(`${String(e)}. Refresh databases to verify the outcome before retrying.`);setUncertain(true);}
        finally{lock.current=false;setBusy(false);}
    };
    const title = `${action==='create'?'Create':action==='alter'?'Alter':'Drop'} Database`;
    return <Dialog open title={title} onClose={()=>{if(!lock.current)onClose();}} footer={<><Button disabled={busy} onClick={onClose}>Cancel</Button><Button variant={action==='drop'?'danger':'primary'} disabled={busy||loading||uncertain||!sql||(action==='drop'&&confirmation!==name)} onClick={()=>void submit()}>{busy?'Executing…':title}</Button></>}>
        <div className="df-db-fields">
            <label className="df-db-field">Database name<Input value={name} disabled={busy||action!=='create'} onChange={e=>setName(e.target.value)} /></label>
            {action==='drop'? <><p role="alert">Permanently deletes all objects and data in this database. This operation cannot be rolled back. Back up your data first.</p><label className="df-db-field">Type the database name to confirm<Input value={confirmation} disabled={busy} onChange={e=>setConfirmation(e.target.value)}/></label></>:<>
            <div className="df-db-field"><label htmlFor="df-db-charset">Character set</label><SearchableSelect id="df-db-charset" label="Character set" value={charset} disabled={loading||busy} onChange={v=>{setCharset(v);setCollation('');}} options={[...new Set(choices.map(o=>o.charset))].sort().map(c=>({value:c,label:c}))}/></div>
            <div className="df-db-field"><label htmlFor="df-db-collation">Collation</label><SearchableSelect id="df-db-collation" label="Collation" value={collation} disabled={loading||busy} onChange={setCollation} options={[{value:'',label:'Server default'},...choices.filter(o=>o.charset===charset).map(o=>({value:o.collation,label:o.collation}))]}/></div>
            {action==='alter'&&<p>Changes database defaults only; existing tables and columns are not converted.</p>}</>}
            {loading&&<p>Loading server metadata…</p>}
            {sql&&<pre className="df-db-preview">{sql};</pre>}
            {error&&<p role="alert" className="break-words">{error}</p>}
        </div>
    </Dialog>;
}
