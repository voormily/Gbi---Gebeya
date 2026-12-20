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
