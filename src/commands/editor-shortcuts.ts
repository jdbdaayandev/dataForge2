import { matchesShortcut } from './registry';
export const editorActions = [
 {id:'run', label:'Execute SQL', options:['F5','Ctrl+Shift+Enter']},
 {id:'selection', label:'Execute selected SQL', options:['Ctrl+Enter','F6']},
 {id:'format', label:'Format SQL', options:['Alt+Shift+F','Ctrl+Shift+F']},
 {id:'stop', label:'Stop execution', options:['Shift+F5','Shift+F6']},
] as const;
export type EditorAction = typeof editorActions[number]['id'];
export type EditorBindings = Record<EditorAction,string>;
const storageKey = 'hexora.editor-shortcuts.v1';
export function defaultEditorBindings(): EditorBindings { return Object.fromEntries(editorActions.map(a=>[a.id,a.options[0]])) as EditorBindings; }
export function loadEditorBindings(): EditorBindings {
 const result = defaultEditorBindings();
 try { const raw = JSON.parse(localStorage.getItem(storageKey) || '{}'); for(const action of editorActions) { if(action.options.some(option=>option===raw?.[action.id])) result[action.id]=raw[action.id]; } } catch { /* defaults */ }
 return result;
}
export function saveEditorBindings(bindings: EditorBindings) { localStorage.setItem(storageKey, JSON.stringify(bindings)); }
export function matchEditorAction(event: KeyboardEvent): EditorAction | undefined { const bindings=loadEditorBindings(); return editorActions.find(a=>matchesShortcut(event,bindings[a.id]))?.id; }
