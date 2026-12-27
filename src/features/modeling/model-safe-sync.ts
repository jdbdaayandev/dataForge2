import type {Metadata} from './model-reverse';
export function metadataSignature(m:Metadata):string {
 if(!m.indexes)throw Error('Index metadata unavailable.');
 return JSON.stringify([m.tables,m.columns,m.keys,m.indexes].map(rows=>rows.map(r=>JSON.stringify(r))));
}
type Review={source:string;schema:string;snapshot:string;signature:string;statement:string};
export function verifyReviewedStep(review:Review,current:Review):void {
 for(const key of ['source','schema','snapshot','signature','statement'] as const)if(review[key]!==current[key])throw Error('Target, model or metadata changed. Compare again.');
 const prefix='`'+current.schema+'`.`';
 if(!/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(current.schema)||!['CREATE TABLE '+prefix,'ALTER TABLE '+prefix].some(p=>current.statement.startsWith(p))||! /^(CREATE TABLE `[^`]+`\.`[^`]+` \(|ALTER TABLE `[^`]+`\.`[^`]+` ADD (COLUMN |INDEX |CONSTRAINT ))/.test(current.statement))throw Error('Unsupported migration statement.');
 // Generated SQL uses doubled quotes, never backslash escapes. Reject stacked statements.
 let quote='',ends=0;
 for(let i=0;i<current.statement.length;i++){
  const c=current.statement[i];
  if(quote){if(c===quote){if(current.statement[i+1]===quote)i++;else quote='';}continue;}
  if(c==="'"||c==='`'){quote=c;continue;}
  if(c===';'){ends++;if(current.statement.slice(i+1).trim())throw Error('Multiple statements are not allowed.');}
 }
 if(quote||ends!==1)throw Error('Expected one complete migration statement.');
}
