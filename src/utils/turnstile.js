/**
 * Cloudflare Turnstile Configuration (`turnstile.js`)
 *
 * Reads `VITE_TURNSTILE_SITE_KEY` from the Vite environment and exposes `isTurnstileConfigured`.
 * Auth forms check `isTurnstileConfigured` to gate submit/OAuth buttons until verification completes.
 */
export const TURNSTILE_SITE_KEY = String(import.meta.env?.VITE_TURNSTILE_SITE_KEY || '').trim();
export const isTurnstileConfigured = Boolean(TURNSTILE_SITE_KEY);
