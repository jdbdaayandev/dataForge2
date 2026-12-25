const fs=require('node:fs');
const path=require('node:path');
const file=path.resolve('src/features/query/query.service.ts');
const source=fs.readFileSync(file,'utf8');
const marker='// hexora-performance-v1';
if(source.includes(marker)){console.log('Already registered');process.exit(0);}
const anchor="return invoke<QueryResult>('database_mysql_execute', { input });";
if(source.split(anchor).length!==2)throw new Error('Unexpected query service; no changes made');
const replacement=`${marker}
    const start = performance.now();
    return invoke<QueryResult>('database_mysql_execute', { input }).then(result => {
        recordQueryTiming({ durationMs: performance.now() - start, backendMs: result.elapsedMs, rows: result.rows.length, ok: true });
        return result;
    }, error => {
        recordQueryTiming({ durationMs: performance.now() - start, backendMs: null, rows: 0, ok: false });
        throw error;
    });`;
const extra=`
export type QueryTiming = { durationMs: number; backendMs: number | null; rows: number; ok: boolean };
const queryTimings: QueryTiming[] = [];
function recordQueryTiming(sample: QueryTiming): void {
    queryTimings.push(sample);
    if (queryTimings.length > 200) queryTimings.shift();
}
export function getQueryTimings(): QueryTiming[] { return queryTimings.map(sample => ({ ...sample })); }
export function clearQueryTimings(): void { queryTimings.length = 0; }
if (import.meta.env.DEV) {
    Object.defineProperty(window, 'hexoraPerformance', { configurable: true, value: Object.freeze({ samples: getQueryTimings, clear: clearQueryTimings }) });
}
`;
const backup=file+'.phase151.bak';
fs.copyFileSync(file,backup,fs.constants.COPYFILE_EXCL);
fs.writeFileSync(file,source.replace(anchor,replacement)+extra);
console.log('Query timing registered; backup: '+backup);
