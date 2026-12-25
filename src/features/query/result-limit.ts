export const RESULT_LIMITS: readonly number[] = [100, 500, 1000, 5000, 10000, 50000, 100000];
const key = 'hexora.query.resultLimit.v1';
export function normalizeResultLimit(value: number): number {
    return RESULT_LIMITS.includes(value) ? value : 1000;
}
export function loadResultLimit(): number {
    try { return normalizeResultLimit(Number(localStorage.getItem(key))); }
    catch { return 1000; }
}
export function saveResultLimit(value: number): void {
    if (!RESULT_LIMITS.includes(value)) throw new Error('Invalid query result cap.');
    localStorage.setItem(key, String(value));
    window.dispatchEvent(new Event('hexora:result-limit'));
}
