import { describe, it, expect } from 'vitest';
import { detectSensitiveData } from '../src/features/sensitive-detector/sensitive-engine';
describe('sensitive data detector', () => {
 it('detects Philippine identifier names', () => { expect(detectSensitiveData([{column:'sss_number'},{column:'philHealth'},{column:'pagibig'},{column:'tin'},{column:'philsys'}])).toHaveLength(5); });
 it('detects camel case passwords', () => expect(detectSensitiveData([{column:'passwordHash'}])[0].kind).toBe('password'));
 it('detects email and does not return values', () => { const result=detectSensitiveData([{column:'value',values:['sample@example.test',null]}]); expect(result[0].matched).toBe(1); expect(JSON.stringify(result)).not.toContain('sample@example.test'); });
 it('detects Philippine mobile patterns', () => expect(detectSensitiveData([{column:'value',values:['+63 917 123 4567']}])[0].kind).toBe('phone'));
 it('checks card checksum', () => { expect(detectSensitiveData([{column:'value',values:['4111111111111111','4111111111111112']}])[0].matched).toBe(1); });
 it('rejects oversized samples', () => expect(() => detectSensitiveData([{column:'value',values:Array(101).fill('x')}])).toThrow());
 it('does not infer government IDs from arbitrary digits', () => expect(detectSensitiveData([{column:'value',values:['123456789']}])).toEqual([]));
});
