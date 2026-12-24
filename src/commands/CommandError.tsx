import { Button } from "../components/ui";
import { useCommands } from './CommandContext';
export default function CommandError() {
  const {error, clearError} = useCommands();
  return error ? <div className="command-error" role="alert"><span>{error}</span><Button size="sm" variant="outline" onClick={clearError}>Dismiss</Button></div> : null;
}
