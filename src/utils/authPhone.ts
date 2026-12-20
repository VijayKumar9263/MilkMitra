import { isValidIndianMobile } from '@/utils/sharing';

/**
 * Extract normalized 10-digit Indian mobile number from user input
 * (strips +91, leading 0, spaces, dashes).
 */
export function normalizeIndianMobile10(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

/**
 * Maps a validated 10-digit Indian mobile number to a deterministic synthetic
 * Firebase Email/Password identifier so vendors sign up & sign in with
 * Phone Number + Password only (no email required, zero SMS OTP cost).
 */
export function mobileToAuthEmail(rawMobile: string): string {
  if (!isValidIndianMobile(rawMobile)) {
    throw new Error('Enter a valid 10-digit Indian mobile number starting with 6-9.');
  }
  const ten = normalizeIndianMobile10(rawMobile);
  return `${ten}@phone.milkmitra.app`;
}

/**
 * Accepts either a 10-digit mobile number or an email address (e.g. for Platform Admin).
 */
export function identifierToAuthEmail(identifier: string): string {
  const trimmed = identifier.trim();
  if (trimmed.includes('@')) {
    return trimmed.toLowerCase();
  }
  return mobileToAuthEmail(trimmed);
}
