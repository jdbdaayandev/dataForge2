export type Preferences = { fontSize: number; density: 'compact'|'comfortable'; statusBar: boolean; toolbar: boolean; sidebar: boolean; editorFontSize: number; tabSize: number; wordWrap: boolean; lineNumbers: boolean; pageSize: number; confirmDelete: boolean; timeout: number; exportFormat: 'csv'|'json'|'sql' };
export const defaults: Preferences = {fontSize:13,density:'compact',statusBar:true,toolbar:true,sidebar:true,editorFontSize:14,tabSize:4,wordWrap:false,lineNumbers:true,pageSize:100,confirmDelete:true,timeout:30,exportFormat:'csv'};
const key='dataforge.preferences.v2';
export function loadPreferences(): Preferences {try {const raw=JSON.parse(localStorage.getItem(key)||'{}');return {...defaults,...raw};}catch{return {...defaults};}}
export function savePreferences(value:Preferences){localStorage.setItem(key,JSON.stringify(value));}
