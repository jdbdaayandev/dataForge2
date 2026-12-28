import type { RelationshipTable } from './relationship-engine';
import type { PreviewSample } from './anonymization-preview';
import { importAnonymizationProfile } from './anonymization-profiles';
export function parseWizardInput(profile:string, metadata:string, samples:string){
 if(metadata.length>2097152||samples.length>4194304)throw Error('Input exceeds preview size limit.');
 const tables:unknown=JSON.parse(metadata), rows:unknown=JSON.parse(samples);
 if(!Array.isArray(tables)||!tables.length||tables.length>1000||!Array.isArray(rows)||rows.length>1000)throw Error('Invalid preview input.');
 for(const t of tables){if(!t||typeof t.id!=='string'||!Array.isArray(t.columns)||!t.columns.length||t.columns.length>4096)throw Error('Invalid metadata.');for(const c of t.columns)if(!c||typeof c.name!=='string'||typeof c.nullable!=='boolean'||typeof c.protected!=='boolean'||!Number.isSafeInteger(c.maxCharacters)||c.maxCharacters<0)throw Error('Invalid column metadata.');}
 let count=0;for(const s of rows){if(!s||typeof s.table!=='string'||!Array.isArray(s.rows)||s.rows.length>1000)throw Error('Invalid samples.');count+=s.rows.length;if(count>10000)throw Error('Too many samples.');for(const r of s.rows)if(!Array.isArray(r)||r.length>4096||r.some((v:unknown)=>v!==null&&typeof v!=='string'))throw Error('Invalid sample row.');}
 return {profile:importAnonymizationProfile(profile),tables:tables as RelationshipTable[],samples:rows as PreviewSample[]};
}
