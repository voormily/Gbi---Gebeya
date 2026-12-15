import { requireSupabase } from './supabaseClient.js';

export function ok(data) {
  return { data, error: null };
}

export function fail(message, code = undefined) {
  return { data: null, error: code ? { message, code } : { message } };
}

export function normalizeError(error, fallbackMessage) {
  if (!error) return fail(fallbackMessage);
  return fail(error.message || fallbackMessage, error.code);
}

/**
 * Runs a Supabase operation after ensuring the client is configured.
 * @param {(client: import('@supabase/supabase-js').SupabaseClient) => Promise<{data: any, error: any}>} handler
 */
export async function withClient(handler) {
  const { client, error } = requireSupabase();
  if (error) return { data: null, error };
  try {
    return await handler(client);
  } catch (err) {
    return normalizeError(err, 'Unexpected Supabase client error.');
  }
}

export async function getAuthenticatedUserId(client) {
  const { data, error } = await client.auth.getUser();
  if (error || !data?.user) {
    return { userId: null, error: fail('Authentication required.', error?.code) };
  }
  return { userId: data.user.id, error: null };
}

export function isValidEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function validatePasswordStrength(password) {
  if (typeof password !== 'string' || password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return 'Password must include at least one letter and one number.';
  }
  return null;
}

export function toSlug(text) {
  return String(text || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
