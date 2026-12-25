/**
 * Shared Input Validation Rules (`validation.js`)
 *
 * Provides reusable client-side validators for GBI Gebeya forms and services:
 * - `validateEthiopianPhone` / `normalizeEthiopianPhone`: enforces 10-digit local (`09`/`07`) or
 *   12-digit international (`+2519`/`+2517`) numbers, ignoring formatting spaces/hyphens/parentheses.
 * - `validateEmail`: basic email format check.
 * - `validateRequiredText`: trimmed minimum-length check with field label in the error message.
 */

/**
 * Validates an Ethiopian phone number.
 * - Local format starting with 09 or 07: must be exactly 10 digits (e.g. 0911223344).
 * - International format starting with +251: must be +251 followed by 9 digits starting with 9 or 7 (12 digits total, e.g. +251911223344).
 *
 * Spaces and hyphens are ignored during digit counting.
 * Returns an error message string if invalid, or null if valid.
 */
export function validateEthiopianPhone(value, { required = true } = {}) {
  const raw = String(value ?? '').trim();
  if (!raw) {
    return required ? 'Phone number is required.' : null;
  }

  const compact = raw.replace(/[\s()-]/g, '');

  if (compact.startsWith('+251')) {
    const digitsOnly = compact.slice(1);
    if (!/^\d+$/.test(digitsOnly)) {
      return 'Phone number must contain only digits after +251.';
    }
    if (digitsOnly.length !== 12) {
      return 'Phone numbers starting with +251 must be exactly 12 digits (e.g. +251911223344).';
    }
    if (!/^251[79]\d{8}$/.test(digitsOnly)) {
      return 'Phone numbers starting with +251 must be followed by 9 or 7 (e.g. +251911223344).';
    }
    return null;
  }

  if (compact.startsWith('0')) {
    if (!/^\d+$/.test(compact)) {
      return 'Phone number must contain only digits.';
    }
    if (!/^0[79]/.test(compact)) {
      return 'phone numbers must start with 09 or 07.';
    }
    if (compact.length !== 10) {
      return 'Phone numbers starting with 09 or 07 must be exactly 10 digits (e.g. 0911223344).';
    }
    return null;
  }

  return 'Enter a valid phone number: 10 digits starting with 09/07, or 12 digits starting with +251.';
}

/**
 * Normalizes a valid Ethiopian phone number by removing formatting spaces/hyphens.
 */
export function normalizeEthiopianPhone(value) {
  return String(value ?? '')
    .trim()
    .replace(/[\s()-]/g, '');
}

/**
 * Validates an email address format.
 */
export function validateEmail(value) {
  const clean = String(value ?? '').trim();
  if (!clean) return 'Email address is required.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
    return 'Please enter a valid email address.';
  }
  return null;
}

/**
 * Validates a required text field with minimum trimmed length.
 */
export function validateRequiredText(value, label, minLength = 2) {
  const clean = String(value ?? '').trim();
  if (clean.length < minLength) {
    return `${label} must be at least ${minLength} characters.`;
  }
  return null;
}
