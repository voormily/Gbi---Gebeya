/**
 * Shared Service Layer Helpers (`serviceHelpers.js`)
 *
 * Standardizes return shapes, error masking, and auth/validation helpers across all `src/services/*` modules.
 *
 * Exports:
 * - `ok(data)` / `fail(message, code)`: uniform `{ data, error }` result builders.
 * - `normalizeError(error, fallback)`: hides internal Supabase/SQL/RLS/PostgREST error messages from end users
 *   (logs the raw error in dev mode under `[service error masked]`) while passing safe business messages through.
 * - `withClient(handler)`: guards calls behind `requireSupabase()` and catches unexpected exceptions.
 * - `getAuthenticatedUserId(client)`: resolves the current signed-in user ID.
 * - `isValidEmail`, `validatePasswordStrength`, `toSlug`: lightweight shared format helpers.
 */
import { requireSupabase } from './supabaseClient.js';

const INTERNAL_ERROR_PATTERN =
  /supabase|sql\s*editor|migration|bucket|row-level security|\brls\b|policy|schema cache|pgrst|relation\s+"|column\s+"|function\s+public\.|syntax error|permission denied for|foreign key|violates\s+|service_role|anon[\s_-]*key|\.env|jwt\s+secret|postgrest/i;

export function ok(data) {
  return { data, error: null };
}

export function fail(message, code = undefined) {
  return { data: null, error: code ? { message, code } : { message } };
}

export function normalizeError(error, fallbackMessage = 'Something went wrong. Please try again.') {
  if (!error) return fail(fallbackMessage);

  const rawMessage = typeof error.message === 'string' ? error.message.trim() : '';
  if (!rawMessage || INTERNAL_ERROR_PATTERN.test(rawMessage)) {
    if (import.meta.env?.DEV) {
      console.error('[service error masked]', error);
    }
    return fail(fallbackMessage, error.code);
  }

  return fail(rawMessage, error.code);
}

/**
 * Runs a backend operation after ensuring the client is configured.
 * @param {(client: import('@supabase/supabase-js').SupabaseClient) => Promise<{data: any, error: any}>} handler
 */
export async function withClient(handler) {
  const { client, error } = requireSupabase();
  if (error) return { data: null, error };
  try {
    return await handler(client);
  } catch (err) {
    return normalizeError(err, 'Unable to complete the request right now. Please try again.');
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
