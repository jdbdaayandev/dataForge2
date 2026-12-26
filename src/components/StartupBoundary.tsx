import { Component, type ReactNode, type ErrorInfo } from 'react';

export function StartupScreen({ loading = false, message, detail }: { loading?: boolean; message: string; detail?: string }) {
  return <main className="hex-startup" role={loading ? 'status' : 'alert'}><section>
    <h1>Hexora</h1><p>{message}</p>
    {detail && <details><summary>Technical details</summary><pre>{detail}</pre></details>}
    <button type="button" onClick={() => window.location.reload()}>Reload application</button>
    <small>Reloading may discard unsaved queries. Saved connections are not reset.</small>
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
