/** Pure mapping planner. Never converts values or writes records. */
export interface DestinationColumn { readonly name:string; readonly nullable:boolean; readonly hasDefault:boolean; readonly generated:boolean; readonly autoIncrement:boolean }
export interface TransferColumnMapping { readonly source:string; readonly target:string }
export interface MappingReview { readonly mappings:readonly TransferColumnMapping[]; readonly missingRequired:readonly string[]; readonly unusedSources:readonly string[]; readonly valid:boolean }
const key=(s:string)=>s.toLowerCase();
function validateNames(names:readonly string[],label:string){
 if(!Array.isArray(names)||names.length>4096||Array.from(names).some(n=>typeof n!=='string'||!n.trim()||n.length>1024||/[\x00-\x1f\x7f]/.test(n))||new Set(names.map(key)).size!==names.length)throw Error(`Invalid or ambiguous ${label} columns.`);
}
function inventory(sources:readonly string[],targets:readonly DestinationColumn[]){
 validateNames(sources,'source');validateNames(targets.map(t=>t.name),'destination');
 for(const t of targets)for(const flag of [t.nullable,t.hasDefault,t.generated,t.autoIncrement])if(typeof flag!=='boolean')throw Error('Incomplete destination metadata.');
 return new Map(targets.map(t=>[t.name,t]));
}
export function suggestColumnMappings(sources:readonly string[],targets:readonly DestinationColumn[]):MappingReview{
 inventory(sources,targets);const lookup=new Map(sources.map(s=>[key(s),s]));
 const mappings:TransferColumnMapping[]=[];
 for(const t of targets){const s=lookup.get(key(t.name));if(s!==undefined&&!t.generated&&!t.autoIncrement)mappings.push({source:s,target:t.name});}
 return reviewColumnMappings(sources,targets,mappings);
}
export function reviewColumnMappings(sources:readonly string[],targets:readonly DestinationColumn[],mappings:readonly TransferColumnMapping[]):MappingReview{
 const destination=inventory(sources,targets),available=new Set(sources),usedSources=new Set<string>(),usedTargets=new Set<string>();
 if(!Array.isArray(mappings)||mappings.length>4096)throw Error('Invalid mappings.');
 const result=Array.from(mappings,m=>{const t=destination.get(m.target);if(!available.has(m.source)||!t||t.generated||t.autoIncrement)throw Error('Unknown or read-only mapping column.');if(usedSources.has(m.source)||usedTargets.has(m.target))throw Error('Duplicate mapping column.');usedSources.add(m.source);usedTargets.add(m.target);return Object.freeze({source:m.source,target:m.target});});
 const missingRequired=targets.filter(t=>!t.generated&&!t.autoIncrement&&!t.nullable&&!t.hasDefault&&!usedTargets.has(t.name)).map(t=>t.name);
 return Object.freeze({mappings:Object.freeze(result),missingRequired:Object.freeze(missingRequired),unusedSources:Object.freeze(sources.filter(s=>!usedSources.has(s))),valid:result.length>0&&missingRequired.length===0});
}
