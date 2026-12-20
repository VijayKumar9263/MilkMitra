import { describe, expect, it } from 'vitest';
import {
  identifierToAuthEmail,
  mobileToAuthEmail,
  normalizeIndianMobile10,
} from '@/utils/authPhone';

describe('Phone Number + Password Auth Mapping', () => {
  it('normalizes 10-digit, 0-prefixed, and +91-prefixed Indian mobile numbers', () => {
    expect(normalizeIndianMobile10('9876543210')).toBe('9876543210');
    expect(normalizeIndianMobile10('+91 98765 43210')).toBe('9876543210');
    expect(normalizeIndianMobile10('09876543210')).toBe('9876543210');
  });

  it('maps valid mobile numbers to synthetic Firebase auth identifiers and rejects invalid ones', () => {
    expect(mobileToAuthEmail('9876543210')).toBe('9876543210@phone.milkmitra.app');
    expect(mobileToAuthEmail('+91 9876543210')).toBe('9876543210@phone.milkmitra.app');
    expect(() => mobileToAuthEmail('1234567890')).toThrow();
    expect(() => mobileToAuthEmail('98765')).toThrow();
  });

  it('passes through Admin email addresses while mapping mobile numbers', () => {
    expect(identifierToAuthEmail('admin@milkmitra.in')).toBe('admin@milkmitra.in');
    expect(identifierToAuthEmail('9876543210')).toBe('9876543210@phone.milkmitra.app');
  });
});
