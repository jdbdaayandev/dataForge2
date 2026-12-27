import {useState} from 'react';
import {Button,Dialog} from '../../components/ui';
export default function ModelSqlPreview({sql,imported,onClose,title="Generated SQL"}:{title?:string;sql:string;imported:boolean;onClose:()=>void}){
 const [status,setStatus]=useState('');
 const copy=async()=>{try{await navigator.clipboard.writeText(sql);setStatus('SQL copied.');}catch{setStatus('Clipboard unavailable. Select and copy the SQL manually.');}};
 return <Dialog open size="wide" title={title} onClose={onClose} footer={<><Button onClick={onClose}>Close</Button><Button variant="primary" onClick={()=>void copy()}>{title==="Generated SQL"?"Copy SQL":"Copy report"}</Button></>}><div className="hex-model-sql"><small>Draft only. No SQL is executed. Review defaults, server version and target schema.</small>{imported&&<p role="alert">Imported models may omit indexes, attributes and constraints. Imported defaults may need manual correction. Do not use this script as a schema backup.</p>}<textarea aria-label="Generated SQL" readOnly spellCheck={false} value={sql}/><small role="status">{status}</small></div></Dialog>;
}
