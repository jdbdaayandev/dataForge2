export interface DestinationColumn { name:string; type:string; nullable:boolean; defaultValue:string|null; extra:string; }
export type ColumnMapping = (string|null)[];
export const writable=(c:DestinationColumn)=>!/(auto_increment|(?:virtual|stored|persistent) generated)/i.test(c.extra);
export const required=(c:DestinationColumn)=>writable(c)&&!c.nullable&&c.defaultValue===null;
export function autoMap(source:string[],columns:DestinationColumn[]):ColumnMapping {
    const used=new Set<string>();
    return source.map(s=>{const matches=columns.filter(c=>writable(c)&&c.name.toLowerCase()===s.toLowerCase());
        if(matches.length!==1||used.has(matches[0].name))return null;
        used.add(matches[0].name);return matches[0].name;});
}
export function mappingErrors(mapping:ColumnMapping,columns:DestinationColumn[],width:number):string[]{
    const errors:string[]=[];const used=new Set<string>();
    if(mapping.length!==width)errors.push('Mapping does not match source width.');
    for(const name of mapping){if(name===null)continue;
        if(!columns.some(c=>c.name===name&&writable(c)))errors.push(`Unavailable destination: ${name}`);
        if(used.has(name))errors.push(`Duplicate destination: ${name}`);used.add(name);}
    if(!used.size)errors.push('Map at least one source column.');
    for(const c of columns)if(required(c)&&!used.has(c.name))errors.push(`Required destination not mapped: ${c.name}`);
    return errors;
}
