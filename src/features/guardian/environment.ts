import type { GuardianAssessment } from './guardian.service';
export type Environment = 'unclassified' | 'development' | 'testing' | 'production';
export const environments: Environment[] = ['unclassified', 'development', 'testing', 'production'];
const key = (id: string) => `hexora.guardian.environment.v1.${id}`;
export function readEnvironment(id: string): Environment {
    const value = localStorage.getItem(key(id));
    if (value === null) return 'unclassified';
    if (!environments.includes(value as Environment)) throw new Error('Invalid stored environment policy.');
    return value as Environment;
}
export function writeEnvironment(id: string, value: Environment) {
    localStorage.setItem(key(id), value);
}
export function policyBlock(environment: Environment, assessment: GuardianAssessment): string | null {
    if (environment !== 'production') return null;
    // Only metadata-like single statements are admitted by this conservative advisory policy.
    if (assessment.risk === 'low' && ['SHOW', 'DESCRIBE', 'DESC'].includes(assessment.statementKind)) return null;
    return 'Production policy blocks this statement. Only single SHOW, DESCRIBE and DESC statements are permitted in this SQL workspace.';
}
