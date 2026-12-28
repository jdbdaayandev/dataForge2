import type {StreamResult} from './migration-stream';
export interface VerificationEvidence {
 sourceSnapshotRows: bigint;
 targetBeforeRows: bigint;
 targetAfterRows: bigint;
 /** Adapter must establish consistent source snapshot and exclude unrelated target writes. */
 consistentCounts: boolean;
 /** Optional independently verified comparison of mapped values, including skipped rows. */
 contentCheck?: 'match'|'mismatch'|'not-checked';
}
export interface VerificationReport {
 status: 'counts-match'|'mismatch'|'inconclusive';
 expectedTargetRows: string;
 actualTargetRows: string;
 processedRows: string;
 warnings: string[];
 contentCheck: 'match'|'mismatch'|'not-checked';
}
export function verifyMigration(result: StreamResult, evidence: VerificationEvidence): VerificationReport {
 for(const n of [result.confirmedRows,result.skippedDuplicates]) if(!Number.isSafeInteger(n)||n<0) throw Error('Invalid transfer counters.');
 for(const n of [evidence.sourceSnapshotRows,evidence.targetBeforeRows,evidence.targetAfterRows]) if(typeof n!=='bigint'||n<0n) throw Error('Invalid count evidence.');
 const processed=BigInt(result.confirmedRows)+BigInt(result.skippedDuplicates);
 const expected=evidence.targetBeforeRows+BigInt(result.confirmedRows);
 const contentCheck=evidence.contentCheck??'not-checked';
 if(!['match','mismatch','not-checked'].includes(contentCheck)) throw Error('Invalid content evidence.');
 const warnings:string[]=[];
 if(result.status!=='completed') warnings.push('Transfer did not complete.');
 if(result.uncertainBatch) warnings.push('A batch may have committed without confirmation.');
 if(evidence.consistentCounts!==true) warnings.push('Counts may include concurrent changes or inconsistent snapshots.');
 if(result.skippedDuplicates) warnings.push('Skipped duplicates are not confirmed inserts and may contain different values.');
 if(contentCheck==='not-checked') warnings.push('Row counts do not establish content integrity.');
 const mismatch=processed!==evidence.sourceSnapshotRows||expected!==evidence.targetAfterRows||contentCheck==='mismatch';
 if(processed!==evidence.sourceSnapshotRows) warnings.push('Processed count differs from source snapshot.');
 if(expected!==evidence.targetAfterRows) warnings.push('Destination count differs from expected count.');
 if(contentCheck==='mismatch') warnings.push('Mapped content differs.');
 const status=result.status!=='completed'||result.uncertainBatch||evidence.consistentCounts!==true?'inconclusive':mismatch?'mismatch':'counts-match';
 return {status,expectedTargetRows:String(expected),actualTargetRows:String(evidence.targetAfterRows),processedRows:String(processed),warnings,contentCheck};
}
