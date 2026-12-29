import {WorkspacePanel} from "../../components/ui/WorkspacePanel";
import {useToolCloseGuard} from "../../layouts/tool-close";
import {useRef,useState} from 'react';
import {Button, Textarea} from '../../components/ui';
import {createAnonymizationProfileStore,exportAnonymizationProfile,importAnonymizationProfile,type AnonymizationProfile} from './anonymization-profiles';
import {previewAnonymization} from './anonymization-preview';
import {generatePseudonymKey} from './pseudonym-engine';
import {parseWizardInput} from './wizard-input';
import './anonymization-wizard.css';
const example={version:1,id:'demo',name:'Demo profile',rules:[{table:'employees',column:'email',kind:'synthetic',replacement:'email'}],relationships:[]};
const pretty=(v:unknown)=>JSON.stringify(v,null,2);
export default function AnonymizationWizard({onClose}:{onClose:()=>void}){
 const [step,setStep]=useState(0),[profile,setProfile]=useState(pretty(example)),[metadata,setMetadata]=useState(pretty([{id:'employees',columns:[{name:'email',nullable:false,protected:false,maxCharacters:100}]}])),[samples,setSamples]=useState(pretty([{table:'employees',rows:[['demo@example.test']]}]));
 const [saved,setSaved]=useState<AnonymizationProfile[]>([]),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[report,setReport]=useState<Awaited<ReturnType<typeof previewAnonymization>>|null>(null);const lock=useRef(false);
 useToolCloseGuard(()=>!lock.current);
 const store=()=>createAnonymizationProfileStore(window.localStorage);
 const act=(fn:()=>void)=>{try{fn();setMessage('');}catch{setMessage('Invalid configuration or profile storage unavailable.');}};
 const change=(setter:(v:string)=>void,value:string)=>{setter(value);setReport(null);setMessage('');};
 async function run(){if(lock.current)return;lock.current=true;setBusy(true);setReport(null);setMessage('');let key:Uint8Array|undefined;try{const input=parseWizardInput(profile,metadata,samples);key=generatePseudonymKey();setReport(await previewAnonymization(input.profile,input.tables,input.samples,key,1000));setStep(2);}catch{setMessage('Preview failed. Check profile rules, column metadata and sample format.');}finally{key?.fill(0);lock.current=false;setBusy(false);}}
 return <WorkspacePanel title="Data Anonymization" footer={<><Button disabled={busy||step===0} onClick={()=>setStep(s=>s-1)}>Back</Button><Button disabled={busy} onClick={onClose}>Close</Button>{step===0?<Button variant="primary" onClick={()=>act(()=>{importAnonymizationProfile(profile);setStep(1);})}>Next</Button>:<Button variant="primary" loading={busy} onClick={()=>void run()}>Run preview</Button>}</>}>
 <div className="hex-anon"><div className="hex-anon-steps">{['Profile','Metadata & samples','Review'].map((label,i)=><strong key={label} aria-current={step===i?'step':undefined}>{i+1}. {label}</strong>)}</div><p>Offline dry run only. No database connection or writes. Use artificial samples; do not paste production secrets. A fresh temporary key is used for each preview.</p>
 {step===0&&<><div className="hex-anon-actions"><Button onClick={()=>act(()=>setSaved(store().list()))}>Load saved profiles</Button><Button onClick={()=>act(()=>{store().save(importAnonymizationProfile(profile));setSaved(store().list());})}>Save new profile</Button><Button onClick={()=>act(()=>setProfile(exportAnonymizationProfile(importAnonymizationProfile(profile))))}>Format JSON</Button></div>{saved.map(p=><div className="hex-anon-actions" key={p.id}><span>{p.name}</span><Button onClick={()=>change(setProfile,pretty(p))}>Load</Button><Button variant="danger" onClick={()=>{if(window.confirm('Delete this saved profile?'))act(()=>{store().remove(p.id);setSaved(store().list());});}}>Delete</Button></div>)}<label>Profile JSON<Textarea value={profile} onChange={e=>change(setProfile,e.target.value)} spellCheck={false}/></label></>}
 {step===1&&<><label>Text column metadata JSON<Textarea disabled={busy} value={metadata} onChange={e=>change(setMetadata,e.target.value)} spellCheck={false}/></label><label>Sample rows JSON<Textarea disabled={busy} value={samples} onChange={e=>change(setSamples,e.target.value)} spellCheck={false}/></label></>}
 {step===2&&report&&<><p>Checked: {report.checked} · Invalid: {report.invalid} · Unsampled tables: {report.unsampledTables.length}</p><table><thead><tr>{['Table','Checked','Changed','Unchanged','Invalid','Truncated'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{report.tables.map(t=><tr key={t.table}><td>{t.table}</td><td>{t.checked}</td><td>{t.changed}</td><td>{t.unchanged}</td><td>{t.invalid}</td><td>{t.truncated?'Yes':'No'}</td></tr>)}</tbody></table><p>Sample validation does not establish database-wide anonymity or integrity.</p></>}
 {message&&<p role="alert">{message}</p>}</div></WorkspacePanel>;
}
