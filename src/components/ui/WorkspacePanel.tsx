import type {ReactNode} from 'react';
import './workspace-panel.css';
export function WorkspacePanel({title,children,footer}:{title:string;children:ReactNode;footer?:ReactNode}){return <section className="hx-tool-panel" aria-label={title}><header className="df-dialog-header"><strong>{title}</strong></header><div className="hx-tool-body">{children}</div>{footer&&<footer className="df-dialog-footer">{footer}</footer>}</section>}
