/**
 * Supabase Client Initialization (`supabaseClient.js`)
 *
 * Creates the singleton browser Supabase client using `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
 * Exports `isSupabaseConfigured`, `supabase`, and `requireSupabase()` so services can fail gracefully
 * with a user-safe message instead of crashing when environment variables are missing.
 */
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env?.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env?.VITE_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

export function requireSupabase() {
  if (!supabase) {
    if (import.meta.env?.DEV) {
      console.warn(
        'Backend client is not configured. Copy .env.example to .env and set the required client environment variables.'
      );
    }
    return {
      client: null,
      error: {
        message: 'Service is temporarily unavailable. Please try again later.',
      },
    };
  }
  return { client: supabase, error: null };
}
