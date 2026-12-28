export interface AuditAccount {
  readonly user: string;
  readonly host: string;
  readonly locked?: boolean;
  readonly globalPrivileges?: readonly string[];
  readonly globalPrivilegesComplete?: boolean;
  readonly grantOption?: boolean;
  readonly tlsRequired?: boolean;
}
export interface AuditSnapshot {
  readonly variables: Readonly<Record<string, string | undefined>>;
  readonly accounts?: readonly AuditAccount[];
  readonly accountsComplete?: boolean;
}
export interface AuditFinding {
  readonly rule: string;
  readonly severity: 'warning' | 'review';
  readonly subject: string;
  readonly recommendation: string;
}
export interface AuditReport {
  readonly findings: readonly AuditFinding[];
  readonly unknown: readonly string[];
}
const switches = ['local_infile', 'require_secure_transport', 'skip_grant_tables', 'general_log'] as const;
const powerful = new Set(['SUPER', 'FILE', 'SHUTDOWN', 'CREATE USER', 'SYSTEM_USER', 'SYSTEM_VARIABLES_ADMIN', 'ALL PRIVILEGES']);
function flag(value: string | undefined): boolean | undefined {
  if (typeof value !== 'string') return undefined;
  const v = value.trim().toUpperCase();
  return v === 'ON' || v === '1' ? true : v === 'OFF' || v === '0' ? false : undefined;
}
export function auditSecurity(snapshot: AuditSnapshot): AuditReport {
  if (!snapshot || !snapshot.variables || typeof snapshot.variables !== 'object' || Array.isArray(snapshot.variables)) throw new Error('Invalid audit snapshot');
  if (snapshot.accounts !== undefined && (!Array.isArray(snapshot.accounts) || snapshot.accounts.length > 10000)) throw new Error('Invalid account collection');
  const findings: AuditFinding[] = [];
  const unknown: string[] = [];
  const add = (rule: string, severity: AuditFinding['severity'], subject: string, recommendation: string) => findings.push({rule, severity, subject, recommendation});
  for (const key of switches) {
    const value = flag(snapshot.variables[key]);
    if (value === undefined) { unknown.push(key); continue; }
    if (key === 'skip_grant_tables' && value) add(key, 'warning', key, 'Review immediately: grant enforcement may be disabled.');
    if (key === 'local_infile' && value) add(key, 'review', key, 'Disable local file loading if applications do not require it.');
    if (key === 'require_secure_transport' && !value) add(key, 'review', key, 'Review TLS enforcement and client compatibility before enabling secure transport.');
    if (key === 'general_log' && value) add(key, 'review', key, 'Review log access, retention and possible exposure of sensitive SQL.');
  }
  if (!snapshot.accounts || snapshot.accountsComplete !== true) unknown.push('account inventory completeness');
  const seen = new Set<string>();
  for (const account of (snapshot.accounts ?? []) as readonly AuditAccount[]) {
    if (!account || typeof account.user !== 'string' || typeof account.host !== 'string' || !account.host || account.user.length > 256 || account.host.length > 256) throw new Error('Invalid account identity');
    const id = JSON.stringify([account.user, account.host]);
    if (seen.has(id)) throw new Error('Duplicate account identity');
    seen.add(id);
    if (account.locked === true) continue;
    const subject = `${account.user || '(anonymous)'} @ ${account.host}`;
    if (account.locked !== false) unknown.push(`${subject}: lock status`);
    if (!account.user) add('anonymous-account', 'warning', subject, 'Review whether anonymous access is necessary.');
    if (account.host.includes('%') || account.host.includes('_')) add('broad-host', 'review', subject, 'Review host pattern restrictions and network controls.');
    if (account.grantOption === true) add('grant-option', 'review', subject, 'Confirm privilege delegation is required.');
    else if (account.grantOption !== false) unknown.push(`${subject}: grant option`);
    if (account.tlsRequired === false && flag(snapshot.variables.require_secure_transport) !== true) add('account-tls', 'review', subject, 'Review account transport requirements; local socket access may be appropriate.');
    else if (account.tlsRequired !== true && account.tlsRequired !== false) unknown.push(`${subject}: TLS requirement`);
    if (account.globalPrivileges === undefined || account.globalPrivilegesComplete === false) unknown.push(`${subject}: global privileges`);
    if (account.globalPrivileges !== undefined) {
      if (!Array.isArray(account.globalPrivileges) || account.globalPrivileges.length > 256 || account.globalPrivileges.some(p => typeof p !== 'string' || p.length > 128)) throw new Error('Invalid privileges');
      const elevated = [...new Set(account.globalPrivileges.map(p => p.trim().toUpperCase()).filter(p => powerful.has(p)))];
      if (elevated.length) add('elevated-privileges', 'review', subject, `Verify least privilege for: ${elevated.join(', ')}.`);
    }
  }
  return { findings, unknown };
}
