import { describe, expect, it } from 'vitest';
import { createStarterWorkbook } from '../data/sampleWorkbook';
import { decryptWorkbook, encryptWorkbook, isEncryptedEnvelope } from '../utils/crypto';

describe('AES-256-GCM Workbook Encryption', () => {
  it('encrypts and decrypts with matching password and rejects wrong password', async () => {
    const wb = createStarterWorkbook();
    const env = await encryptWorkbook(wb, 'super-secret-pass', 'my hint');

    expect(isEncryptedEnvelope(env)).toBe(true);
    expect(env.hint).toBe('my hint');
    expect(env.ciphertext).not.toContain('Product Launch Roadmap');

    const decrypted = await decryptWorkbook(env, 'super-secret-pass');
    expect(decrypted.title).toBe(wb.title);
    expect(decrypted.sheets.length).toBe(wb.sheets.length);

    await expect(decryptWorkbook(env, 'wrong-pass')).rejects.toThrow(/Incorrect password/i);
  });
});
