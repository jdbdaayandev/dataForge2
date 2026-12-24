export const EDITOR_FONT_FAMILY = "Consolas, monospace";
export type Preferences = { fontSize: number; density: 'compact'|'comfortable'; statusBar: boolean; toolbar: boolean; sidebar: boolean; editorFontSize: number; editorLineHeight: number; editorMinimap: boolean; tabSize: number; wordWrap: boolean; lineNumbers: boolean; pageSize: number; confirmDelete: boolean; timeout: number; exportFormat: 'csv'|'json'|'sql' };
export const defaults: Preferences = {fontSize:13,density:'compact',statusBar:true,toolbar:true,sidebar:true,editorFontSize:11,editorLineHeight:18,editorMinimap:false,tabSize:4,wordWrap:false,lineNumbers:true,pageSize:100,confirmDelete:true,timeout:30,exportFormat:'csv'};
const key='dataforge.preferences.v2';
export function normalizePreferences(raw: unknown): Preferences {
 const v = raw && typeof raw === 'object' ? raw as Partial<Preferences> : {};
 const integer = (x: unknown, min: number, max: number, fallback: number) => typeof x === 'number' && Number.isInteger(x) && x >= min && x <= max ? x : fallback;
 const bool = (x: unknown, fallback: boolean) => typeof x === 'boolean' ? x : fallback;
 return {fontSize:integer(v.fontSize,11,18,defaults.fontSize),density:v.density==='comfortable'?'comfortable':'compact',statusBar:bool(v.statusBar,true),toolbar:bool(v.toolbar,true),sidebar:bool(v.sidebar,true),editorFontSize:integer(v.editorFontSize,10,28,defaults.editorFontSize),editorLineHeight:integer(v.editorLineHeight,14,40,18),editorMinimap:bool(v.editorMinimap,false),tabSize:integer(v.tabSize,2,8,4),wordWrap:bool(v.wordWrap,false),lineNumbers:bool(v.lineNumbers,true),pageSize:integer(v.pageSize,25,10000,100),confirmDelete:bool(v.confirmDelete,true),timeout:integer(v.timeout,5,600,30),exportFormat:v.exportFormat==='json'||v.exportFormat==='sql'?v.exportFormat:'csv'};
}
export function loadPreferences(): Preferences {try {return normalizePreferences(JSON.parse(localStorage.getItem(key)||'{}'));}catch{return {...defaults};}}
export function savePreferences(value:Preferences){localStorage.setItem(key,JSON.stringify(normalizePreferences(value)));window.dispatchEvent(new Event('dataforge:preferences'));}
