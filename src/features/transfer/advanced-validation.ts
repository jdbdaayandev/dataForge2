import {reviewColumnMappings,type DestinationColumn,type TransferColumnMapping} from './advanced-column-mapping';
import {compileTransformations,type ColumnTransformation,type TransferValue} from './advanced-transformation';
export type ValidationType = {kind:'text';maxCharacters:number}|{kind:'integer';bits:8|16|24|32|64;unsigned:boolean}|{kind:'decimal';precision:number;scale:number;unsigned:boolean};
export interface ValidationColumn extends DestinationColumn {type:ValidationType}
export interface PreviewIssue {row:number;column:string|null;code:'transform'|'null'|'length'|'integer'|'range'|'decimal'}
function checkType(t:ValidationType){switch(t.kind){case 'text':if(Number.isSafeInteger(t.maxCharacters)&&t.maxCharacters>=0)return;break;case 'integer':if([8,16,24,32,64].includes(t.bits)&&typeof t.unsigned==='boolean')return;break;case 'decimal':if(Number.isInteger(t.precision)&&t.precision>=1&&t.precision<=65&&Number.isInteger(t.scale)&&t.scale>=0&&t.scale<=t.precision&&typeof t.unsigned==='boolean')return;break;}throw Error('Unsupported validation metadata.');}
function validate(value:TransferValue,c:ValidationColumn):PreviewIssue['code']|null {
 if(value===null)return c.nullable?null:'null';const t=c.type;
 if(t.kind==='text')return [...value].length>t.maxCharacters?'length':null;
 if(t.kind==='integer'){if(!/^[+-]?\d+$/.test(value))return 'integer';const digits=value.replace(/^[+-]?0*/,'');if(digits.length>20)return 'range';const n=BigInt(value),bits=BigInt(t.bits),max=(1n<<(t.unsigned?bits:bits-1n))-1n,min=t.unsigned?0n:-(1n<<(bits-1n));return n<min||n>max?'range':null;}
 if(!/^[+-]?\d+(?:\.\d+)?$/.test(value))return 'decimal';const [whole,fraction='']=value.replace(/^[+-]/,'').split('.');if(t.unsigned&&value.startsWith('-')&&/[1-9]/.test(value))return 'range';return whole.replace(/^0+/,'').length>t.precision-t.scale||fraction.length>t.scale?'range':null;
}
/** Compile once for streaming validation. */
export function compileRowValidation(sources:readonly string[],targets:readonly ValidationColumn[],mappings:readonly TransferColumnMapping[],rules:readonly ColumnTransformation[]){
 const review=reviewColumnMappings(sources,targets,mappings);if(!review.valid)throw Error('Incomplete mapping.');for(const t of targets)checkType(t.type);
 const transform=compileTransformations(sources,rules);const selected=review.mappings.map(m=>({index:sources.indexOf(m.source),column:structuredClone(targets.find(t=>t.name===m.target)!)}));
 return {columns:Object.freeze(selected.map(m=>m.column.name)),check(row:readonly TransferValue[],rowNumber:number){
 let values:TransferValue[];try{const transformed=transform(row);values=selected.map(m=>transformed[m.index]);}catch{return {values:null,issues:[{row:rowNumber,column:null,code:'transform'} as PreviewIssue]};}
 const issues:PreviewIssue[]=[];selected.forEach((m,i)=>{const code=validate(values[i],m.column);if(code)issues.push({row:rowNumber,column:m.column.name,code});});return {values,issues};
 }};
}
/** Bounded sample only. No database writes or claims about unsampled rows. */
export function previewTransfer(sources:readonly string[],targets:readonly ValidationColumn[],mappings:readonly TransferColumnMapping[],rules:readonly ColumnTransformation[],rows:Iterable<readonly TransferValue[]>,limit=100){
 if(!Number.isInteger(limit)||limit<1||limit>1000)throw Error('Invalid preview limit.');const review=reviewColumnMappings(sources,targets,mappings);if(!review.valid)throw Error('Incomplete mapping.');for(const t of targets)checkType(t.type);
 const transform=compileTransformations(sources,rules);const selected=review.mappings.map(m=>({index:sources.indexOf(m.source),column:targets.find(t=>t.name===m.target)!}));
 const issues:PreviewIssue[]=[],preview:{row:number;values:TransferValue[];valid:boolean}[]=[];let checked=0,invalid=0,truncated=false,bytes=0;
 for(const row of rows){if(checked>=limit){truncated=true;break;}const rowNumber=++checked;let values:TransferValue[];try{const transformed=transform(row);values=selected.map(m=>transformed[m.index]);}catch{issues.push({row:rowNumber,column:null,code:'transform'});invalid++;continue;}
 let valid=true;selected.forEach((m,i)=>{const code=validate(values[i],m.column);if(code){valid=false;if(issues.length<10000)issues.push({row:rowNumber,column:m.column.name,code});}});if(!valid)invalid++;
 const size=values.reduce((n,v)=>n+(v===null?1:v.length*2),0);if(bytes+size<=4*1024*1024){preview.push({row:rowNumber,values,valid});bytes+=size;}
 }
 return {checked,invalid,valid:checked-invalid,issues,preview,truncated,previewOmitted:checked-preview.length};
}
