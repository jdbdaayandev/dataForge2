import type {TableColumn} from '../table-data/table-metadata';
export interface ColumnMapping {source:string;target:string}
export function suggestMappings(source:readonly TableColumn[],target:readonly TableColumn[]):ColumnMapping[]{return source.filter(s=>!s.generated&&target.some(t=>t.name===s.name&&!t.generated)).map(s=>({source:s.name,target:s.name}));}
export function reviewMappings(source:readonly TableColumn[],target:readonly TableColumn[],pairs:readonly ColumnMapping[]):string[]{
 const issues:string[]=[]; const used=new Set<string>(),from=new Set<string>();
 if(!pairs.length)issues.push('Select at least one column.');
 for(const p of pairs){const s=source.find(c=>c.name===p.source),t=target.find(c=>c.name===p.target);if(!s||!t||s.generated||t.generated){issues.push('Unknown or generated column in mapping.');continue;}if(used.has(p.target)||from.has(p.source))issues.push('Duplicate column mapping.');used.add(p.target);from.add(p.source);if(s.dataType!==t.dataType)issues.push(`${p.source} → ${p.target}: type differs; conversion requires review.`);if(s.nullable&&!t.nullable)issues.push(`${p.target}: nullable source may violate NOT NULL.`);}
 for(const t of target)if(!used.has(t.name)&&!t.generated&&!t.autoIncrement&&!t.nullable&&t.defaultValue===null)issues.push(`${t.name}: required destination column is unmapped.`);
 return issues;
}
