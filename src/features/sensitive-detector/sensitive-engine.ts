export type SensitiveKind = 'password' | 'secret' | 'email' | 'phone' | 'payment-card' | 'ph-tin' | 'ph-sss' | 'ph-philhealth' | 'ph-pagibig' | 'ph-national-id' | 'personal-name' | 'address' | 'birth-date' | 'bank-account';
export interface ColumnSample { readonly column: string; readonly values?: readonly unknown[] }
export interface SensitiveFinding { readonly column: string; readonly kind: SensitiveKind; readonly evidence: 'column-name' | 'sample-pattern'; readonly matched: number; readonly inspected: number }
const names: readonly [SensitiveKind, RegExp][] = [
 ['password', /(?:^|_)(?:password|passwd|pwd|password_hash)(?:_|$)/],
 ['secret', /(?:^|_)(?:api_key|access_token|refresh_token|secret|private_key|auth_token)(?:_|$)/],
 ['email', /(?:^|_)(?:email|e_mail)(?:_|$)/],
 ['phone', /(?:^|_)(?:phone|mobile|cellphone|contact_number)(?:_|$)/],
 ['payment-card', /(?:^|_)(?:card_number|credit_card|debit_card|pan)(?:_|$)/],
 ['ph-tin', /(?:^|_)(?:tin|tax_identification_number)(?:_|$)/],
 ['ph-sss', /(?:^|_)(?:sss|sss_number)(?:_|$)/],
 ['ph-philhealth', /(?:^|_)phil_?health(?:_|$)/],
 ['ph-pagibig', /(?:^|_)(?:pag_?ibig|hdmf)(?:_|$)/],
 ['ph-national-id', /(?:^|_)(?:philsys|national_id|psn|pcn)(?:_|$)/],
 ['personal-name', /(?:^|_)(?:first_name|last_name|middle_name|full_name|surname)(?:_|$)/],
 ['address', /(?:^|_)(?:address|street_address)(?:_|$)/],
 ['birth-date', /(?:^|_)(?:birth_date|birthdate|dob|date_of_birth)(?:_|$)/],
 ['bank-account', /(?:^|_)(?:bank_account|bank_account_number|iban)(?:_|$)/],
];
function card(value: string): boolean {
 if (!/^\d[\d -]{11,24}\d$/.test(value)) return false;
 const digits = value.replace(/[ -]/g, '');
 if (digits.length < 13 || digits.length > 19 || /^([0-9])\1+$/.test(digits)) return false;
 let sum = 0; for (let i = digits.length - 1; i >= 0; i--) { let n = Number(digits[i]); if ((digits.length - 1 - i) % 2) { n *= 2; if (n > 9) n -= 9; } sum += n; }
 return sum % 10 === 0;
}
const patterns: readonly [SensitiveKind, (v: string) => boolean][] = [
 ['email', v => /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(v)],
 ['phone', v => /^(?:\+63|63|0)9\d{9}$/.test(v.replace(/[ -]/g, ''))],
 ['payment-card', card],
 ['secret', v => /^-----BEGIN (?:RSA |EC |OPENSSH |ENCRYPTED )?PRIVATE KEY-----/.test(v) || /^(?:ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{30,}|sk_live_[A-Za-z0-9]{16,})$/.test(v)],
];
export function detectSensitiveData(columns: readonly ColumnSample[]): readonly SensitiveFinding[] {
 if (!Array.isArray(columns) || columns.length > 2000) throw new Error('Invalid column collection');
 const findings: SensitiveFinding[] = []; const seen = new Set<string>();
 for (const entry of columns) {
  if (!entry || typeof entry.column !== 'string' || !entry.column.trim() || entry.column.length > 256 || seen.has(entry.column.toLowerCase())) throw new Error('Invalid column metadata');
  seen.add(entry.column.toLowerCase());
  const normalized = entry.column.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase().replace(/[^a-z0-9]+/g, '_');
  const values = entry.values === undefined ? [] : entry.values; if (!Array.isArray(values) || values.length > 100) throw new Error('Invalid sample collection');
  for (const [kind, rule] of names) if (rule.test(normalized)) findings.push({column:entry.column,kind,evidence:'column-name',matched:0,inspected:0});
  const strings = values.filter((v): v is string => typeof v === 'string' && v.length <= 4096 && v.trim().length > 0);
  for (const [kind, rule] of patterns) { const matched = strings.filter(v => rule(v.trim())).length; if (matched) findings.push({column:entry.column,kind,evidence:'sample-pattern',matched,inspected:strings.length}); }
 }
 return findings;
}
