import { invoke } from '@tauri-apps/api/core';

export type GuardianRisk = 'unknown' | 'low' | 'moderate' | 'high' | 'critical';
export interface GuardianAssessment {
  risk: GuardianRisk;
  score: number;
  statementKind: string;
  requiresConfirmation: boolean;
  reasons: string[];
  analysisComplete: boolean;
}

/** Advisory analysis only; never executes SQL or contacts a database. */
export function analyzeQuery(sql: string): Promise<GuardianAssessment> {
  return invoke<GuardianAssessment>('guardian_analyze', { input: { sql } });
}

export interface GuardianImpact { table: string; estimatedRows: string | null; scope: string; note: string }
export function estimateImpact(input: {connectionId: string; database: string | null; sql: string}): Promise<GuardianImpact> {
  return invoke<GuardianImpact>('guardian_estimate', {input});
}
