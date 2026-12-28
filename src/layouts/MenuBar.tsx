import { lazy, Suspense } from "react";
const SensitiveDetector = lazy(() => import("../features/sensitive-detector/SensitiveDetector"));
const SecurityAuditor = lazy(() => import("../features/security-auditor/SecurityAuditor"));
const IndexAdvisor = lazy(() => import("../features/index-advisor/IndexAdvisor"));
const HealthDashboard = lazy(() => import("../features/database-health/HealthDashboard"));
const AutomationDashboard = lazy(() => import("../features/automation/AutomationDashboard"));
const WorkflowDesigner = lazy(() => import("../features/automation/WorkflowDesigner"));
const AnonymizationWizard = lazy(() => import("../features/anonymization/AnonymizationWizard"));
const DataGenerator = lazy(() => import("../features/generator/DataGenerator"));
import LicenseDialog from "../features/licensing/LicenseDialog";
import ComparisonDialog from "../features/comparison/ComparisonDialog";
import DataSyncDialog from "../features/comparison/DataSyncDialog";
import "./menu-trigger.css";
import { Button, Separator } from "../components/ui";
import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { type Theme } from "../hooks/useTheme";
import { useCommands } from "../commands/CommandContext";
import { commands, type CommandId } from "../commands/registry";

type Props = {theme: Theme; setTheme: (theme: Theme) => void; sidebarVisible: boolean; connectionNames?: Record<string,string>; };
type Menu = "File" | "Edit" | "View" | "Database" | "Tools" | "Window" | "Help";
const menus: Menu[] = ["File", "Edit", "View", "Database", "Tools", "Window", "Help"];

export default function MenuBar({sidebarVisible,connectionNames = {}}: Props) {
  const [sensitiveOpen,setSensitiveOpen]=useState(false);
  const [securityOpen,setSecurityOpen]=useState(false);
  const [indexOpen,setIndexOpen]=useState(false);
  const [healthOpen,setHealthOpen]=useState(false);
  const [automationOpen,setAutomationOpen]=useState(false);
  const [workflowOpen,setWorkflowOpen]=useState(false);
  const [anonymizationOpen,setAnonymizationOpen]=useState(false);
  const [generatorOpen,setGeneratorOpen]=useState(false);
  const [comparison,setComparison]=useState<"structure"|"data"|null>(null);
  const [licenseOpen, setLicenseOpen] = useState(false);
  const [active, setActive] = useState<Menu | null>(null);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const outside = (event: PointerEvent) => { if (!ref.current?.contains(event.target as Node)) setActive(null); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setActive(null); };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, []);
  const execute = (action: () => void) => { setActive(null); action(); };
  const {enabled, execute: run} = useCommands();
  const item = (id: CommandId, checked = false) => { const command = commands.find(c => c.id === id)!; return <Button variant="ghost" disabled={!enabled(id)} onClick={() => execute(() => {void run(id);})}><span>{checked && <Check size={14}/>}</span>{command.label}{command.shortcut && <kbd>{command.shortcut}</kbd>}</Button>; };
  return <><nav className="menu-bar relative z-10 flex h-7 shrink-0 items-center border-b border-solid border-border bg-card px-1" aria-label="Application menu" ref={ref}>
    {menus.map(menu => <div className="menu-anchor relative" key={menu}>
      <Button variant="ghost" className="h-6 px-3 hex-menu-trigger" aria-expanded={active === menu} aria-haspopup="true" onPointerEnter={(event) => { if (event.pointerType === "mouse" || event.pointerType === "pen") setActive(current => current === null ? null : menu); }} onClick={() => setActive(current => current === menu ? null : menu)}>{menu}</Button>
      {active === menu && <div className="menu-dropdown">
        {menu === "View" ? <>
          {item('view.sidebar', sidebarVisible)}{item('command.palette')}{item('view.appearance')}

        </> : menu === "File" ? <>
          {item('connection.new')}{item('query.new')}
          <Separator className="my-1"/>{item('window.exit')}
        </> : menu === "Window" ? <>
          {item('query.new')}{item('tab.close')}{item('tab.closeOthers')}{item('tab.closeAll')}{item('tab.next')}{item('tab.previous')}{item('tab.home')}<Separator className="my-1"/>{item('window.minimize')}
          {item('window.maximize')}
        </> : menu === "Help" ? <>{item('help.shortcuts')}<Separator className="my-1"/>{item('help.about')}<Button variant="ghost" onClick={() => execute(() => setLicenseOpen(true))}><span/>License Management</Button></>
        : menu === "Database" ? <>{item("database.refresh")}{item("database.backup")}{item("database.restore")}<Separator className="my-1"/>{item("database.administration")}{item("model.new")}<Separator className="my-1"/><Button variant="ghost" onClick={()=>execute(()=>setComparison("structure"))}><span/>Structure Comparison</Button><Button variant="ghost" onClick={()=>execute(()=>setComparison("data"))}><span/>Data Synchronization</Button></> : menu === "Tools" ? <>{item("data.import")}{item("data.export")}{item("query.history")}{item("query.saved")}<Separator className="my-1"/><Button variant="ghost" onClick={()=>execute(()=>setGeneratorOpen(true))}><span/>Data Generator</Button>{item('query.builder')}<Button variant="ghost" onClick={()=>execute(()=>setAnonymizationOpen(true))}><span/>Data Anonymization</Button><Button variant="ghost" onClick={()=>execute(()=>setWorkflowOpen(true))}><span/>Workflow Designer</Button><Button variant="ghost" onClick={()=>execute(()=>setAutomationOpen(true))}><span/>Automation Management</Button><Button variant="ghost" onClick={()=>execute(()=>setHealthOpen(true))}><span/>Database Health</Button><Button variant="ghost" onClick={()=>execute(()=>setIndexOpen(true))}><span/>Smart Index Advisor</Button><Button variant="ghost" onClick={()=>execute(()=>setSecurityOpen(true))}><span/>Database Security Auditor</Button><Button variant="ghost" onClick={()=>execute(()=>setSensitiveOpen(true))}><span/>Sensitive Data Detector</Button></> : <Button variant="ghost" disabled><span/>Undo</Button>}
      </div>}
    </div>)}
  </nav>{sensitiveOpen&&<Suspense fallback={null}><SensitiveDetector connectionNames={connectionNames} onClose={()=>setSensitiveOpen(false)}/></Suspense>}{securityOpen&&<Suspense fallback={null}><SecurityAuditor connectionNames={connectionNames} onClose={()=>setSecurityOpen(false)}/></Suspense>}{indexOpen&&<Suspense fallback={null}><IndexAdvisor connectionNames={connectionNames} onClose={()=>setIndexOpen(false)}/></Suspense>}{healthOpen&&<Suspense fallback={null}><HealthDashboard connectionNames={connectionNames} onClose={()=>setHealthOpen(false)}/></Suspense>}{automationOpen&&<Suspense fallback={null}><AutomationDashboard onClose={()=>setAutomationOpen(false)}/></Suspense>}{workflowOpen&&<Suspense fallback={null}><WorkflowDesigner onClose={()=>setWorkflowOpen(false)}/></Suspense>}{anonymizationOpen&&<Suspense fallback={null}><AnonymizationWizard onClose={()=>setAnonymizationOpen(false)}/></Suspense>}{generatorOpen&&<Suspense fallback={null}><DataGenerator connectionNames={connectionNames} onClose={()=>setGeneratorOpen(false)}/></Suspense>}{licenseOpen && <LicenseDialog onClose={() => setLicenseOpen(false)}/>}{comparison==="structure"&&<ComparisonDialog connectionNames={connectionNames} onClose={()=>setComparison(null)}/>}{comparison==="data"&&<DataSyncDialog connectionNames={connectionNames} onClose={()=>setComparison(null)}/>}</>;
}
