import { Component, useState, type ReactNode, type ErrorInfo } from 'react';
import { Button } from './ui/Button';

export function StartupScreen({ loading = false, message, detail }: { loading?: boolean; message: string; detail?: string }) {
  const [copyStatus, setCopyStatus] = useState('');
  async function copyDetails() {
    try {
      await navigator.clipboard.writeText(detail || message);
      setCopyStatus('Diagnostics copied. Review before sharing.');
    } catch {
      setCopyStatus('Clipboard unavailable. Select and copy the technical details manually.');
    }
  }
  return <main className="hex-startup" role={loading ? 'status' : 'alert'}><section>
    <svg className={loading ? 'hex-startup-icon hex-startup-spin' : 'hex-startup-icon'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {loading ? <path d="M12 3a9 9 0 1 1-9 9"/> : <><path d="M10.3 4.5 2.7 18a2 2 0 0 0 1.7 3h15.2a2 2 0 0 0 1.7-3L13.7 4.5a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4m0 4h.01"/></>}
    </svg>
    <h1>Hexora</h1><p>{message}</p>
    {detail && <details><summary>Technical details</summary><pre>{detail}</pre><small>Diagnostics may contain local paths or sensitive information. Review before sharing.</small></details>}
    <div className="hex-startup-actions">
      <Button variant="primary" onClick={() => window.location.reload()}>Reload application</Button>
      {detail && <Button variant="outline" onClick={() => void copyDetails()}>Copy diagnostics</Button>}
    </div>
    {copyStatus && <small role="status">{copyStatus}</small>}
    <small>Reloading may discard unsaved queries. Saved connections and settings are not reset.</small>
  </section></main>;
}
export class StartupBoundary extends Component<{ children: ReactNode; onFailure: () => void }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Hexora render failure', error, info.componentStack);
    this.props.onFailure();
  }
  render() {
    return this.state.error ? <StartupScreen message="Hexora encountered an unexpected interface error." detail={this.state.error.stack || this.state.error.message} /> : this.props.children;
  }
}
