import {lazy,Suspense,useCallback} from 'react';
import {ToolCloseContext} from './tool-close';
import {type ToolId,toolTitles} from './tool-registry';
import {EmptyState} from '../components/ui/Feedback';
import '../components/ui/workspace-panel.css';
const Health=lazy(()=>import('../features/database-health/HealthDashboard'));
const Sensitive=lazy(()=>import('../features/sensitive-detector/SensitiveDetector'));
const Security=lazy(()=>import('../features/security-auditor/SecurityAuditor'));
const Indexes=lazy(()=>import('../features/index-advisor/IndexAdvisor'));
const Automation=lazy(()=>import('../features/automation/AutomationDashboard'));
const Workflow=lazy(()=>import('../features/automation/WorkflowDesigner'));
const Anonymization=lazy(()=>import('../features/anonymization/AnonymizationWizard'));
const Migration=lazy(()=>import('../features/migration/MigrationWizard'));
const Generator=lazy(()=>import('../features/generator/DataGenerator'));
export default function ToolWorkspace({id,active,registerGuard,onClose,connectionNames}:{id:ToolId;active:boolean;registerGuard:(id:ToolId,guard:()=>boolean)=>()=>void;onClose:()=>void;connectionNames:Record<string,string>}){const register=useCallback((guard:()=>boolean)=>registerGuard(id,guard),[id,registerGuard]);return <div className="hx-tool-slot" style={{display:active?'flex':'none'}} role="tabpanel" aria-label={toolTitles[id]}><ToolCloseContext.Provider value={register}><Suspense fallback={<EmptyState title={`Loading ${toolTitles[id]}`} loading/>}>{id==='health'?<Health connectionNames={connectionNames}/>:id==='sensitive'?<Sensitive connectionNames={connectionNames}/>:id==='security'?<Security connectionNames={connectionNames} onClose={onClose}/>:id==='indexes'?<Indexes connectionNames={connectionNames} onClose={onClose}/>:id==='automation'?<Automation onClose={onClose}/>:id==='workflow'?<Workflow onClose={onClose}/>:id==='anonymization'?<Anonymization onClose={onClose}/>:id==='migration'?<Migration workspace connectionNames={connectionNames} onClose={onClose}/>:<Generator connectionNames={connectionNames} onClose={onClose}/>}</Suspense></ToolCloseContext.Provider></div>}
