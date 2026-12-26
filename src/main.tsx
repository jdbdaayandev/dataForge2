import { initializeDraftRecovery } from './features/workspace/draft-recovery';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { StartupBoundary, StartupScreen } from './components/StartupBoundary';
import './styles/menu-controls.css';
import './styles/feedback.css';
import './styles/startup-recovery.css';
import './styles/ui-density.css';

const root = ReactDOM.createRoot(document.getElementById('root') as HTMLElement);
function render(node: React.ReactNode) { root.render(node); }
function revealWindow() { if (isTauri()) void invoke('finish_startup').catch(error => console.error('Unable to reveal main window', error)); }
let settled = false;
const timeout = window.setTimeout(() => { if (!settled) { render(<StartupScreen loading message="Startup is taking longer than expected." />); revealWindow(); } }, 10000);
render(<StartupScreen loading message="Starting Hexora…" />);
void initializeDraftRecovery().then(() => import('./App')).then(({ default: App }) => {
  settled = true; window.clearTimeout(timeout);
  render(<React.StrictMode><StartupBoundary onFailure={revealWindow}><App /></StartupBoundary></React.StrictMode>);
}).catch(error => {
  settled = true; window.clearTimeout(timeout);
  console.error('Hexora startup import failed', error);
  render(<StartupScreen message="Hexora could not load its application modules." detail={String(error)} />);
  revealWindow();
});
