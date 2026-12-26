import { describe, expect, it } from 'vitest';
import { createPinCredentials, isValidPinFormat, verifyPin } from '../pin';

describe('pin service', () => {
  it('validates 4-6 digit PIN format', () => {
    expect(isValidPinFormat('1234')).toBe(true);
    expect(isValidPinFormat('123456')).toBe(true);
    expect(isValidPinFormat('123')).toBe(false);
    expect(isValidPinFormat('abcd')).toBe(false);
  });

  it('creates salted SHA-256 hash and verifies correctly', async () => {
    const { salt, hash } = await createPinCredentials('4829');
    expect(salt.length).toBeGreaterThanOrEqual(16);
    expect(hash.length).toBe(64);
    expect(hash).not.toContain('4829');
    expect(await verifyPin('4829', salt, hash)).toBe(true);
    expect(await verifyPin('9999', salt, hash)).toBe(false);
  });
});
