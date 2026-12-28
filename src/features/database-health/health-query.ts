import { executeQuery } from '../query/query.service';
import { HEALTH_STATUS_SQL, HEALTH_VARIABLES_SQL, type MetricRow } from './health-engine';
import type { HealthQuery } from './health-monitor';
/** Uses the existing authorized connection; never accepts arbitrary SQL. */
export const queryHealthMetrics: HealthQuery = async (connectionId, sql) => {
  if (sql !== HEALTH_STATUS_SQL && sql !== HEALTH_VARIABLES_SQL) throw new Error('Unsupported health query');
  const result = await executeQuery({connectionId, database: null, sql, resultLimit: 10000, timeoutSeconds: 15});
  if (result.truncated) throw new Error('Health metrics truncated');
  const name = result.columns.findIndex(c => c.name.toLowerCase() === 'variable_name');
  const value = result.columns.findIndex(c => c.name.toLowerCase() === 'value');
  if (name < 0 || value < 0) throw new Error('Unexpected health result columns');
  const rows: MetricRow[] = [];
  for (const row of result.rows) {
    const n = row[name], v = row[value];
    if (n?.kind === 'text' && v?.kind === 'text') rows.push({Variable_name:n.value, Value:v.value});
  }
  return rows;
};
