/** Retention planning only. Native ownership and filesystem verification are required before deletion. */
export interface RetentionPolicy {keepLatest:number;maxAgeDays?:number}
export interface BackupReceipt {taskId:string;jobId:string;destination:string;completedAt:number;bytes:string}
export function validateRetention(p:RetentionPolicy){if(!Number.isInteger(p.keepLatest)||p.keepLatest<1||p.keepLatest>10000||p.maxAgeDays!==undefined&&(!Number.isInteger(p.maxAgeDays)||p.maxAgeDays<1||p.maxAgeDays>36500))throw Error('Invalid retention policy');}
export function planRetention(taskId:string,receipts:readonly BackupReceipt[],policy:RetentionPolicy,successfulJobId:string,now:number):BackupReceipt[]{
 validateRetention(policy);if(!Number.isSafeInteger(now)||now<0)throw Error('Invalid clock');
 const rows=receipts.filter(r=>r.taskId===taskId);const jobs=new Set<string>(),paths=new Set<string>();
 for(const r of rows){if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(r.jobId)||!Number.isSafeInteger(r.completedAt)||r.completedAt<0||r.completedAt>now||!/^\d+$/.test(r.bytes)||!r.destination||jobs.has(r.jobId)||paths.has(r.destination.toLowerCase()))throw Error('Invalid or duplicate backup receipt');jobs.add(r.jobId);paths.add(r.destination.toLowerCase());}
 if(!jobs.has(successfulJobId))throw Error('Successful backup receipt required');
 rows.sort((a,b)=>b.completedAt-a.completedAt||a.jobId.localeCompare(b.jobId));
 return rows.filter((r,i)=>i>=policy.keepLatest&&r.jobId!==successfulJobId&&(policy.maxAgeDays===undefined||now-r.completedAt>=policy.maxAgeDays*86400000));
}
