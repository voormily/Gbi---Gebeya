/**
 * Verification Email Resend Cooldown Hook (`useResendCooldown.js`)
 *
 * Persists a per-email resend timer (default 60s) in `sessionStorage` so cooldowns survive
 * navigation between `RegisterPage`, `LoginPage`, and `VerifyEmailPage`.
 *
 * Exports `RESEND_COOLDOWN_SECONDS`, `setResendCooldown(email, seconds)`, and
 * `useResendCooldown(email)` returning `{ remaining, startCooldown }`.
 */
import { useCallback, useEffect, useState } from 'react';

export const RESEND_COOLDOWN_SECONDS = 60;

function storageKeyFor(email) {
  return `gbi_verify_resend_${String(email || '').trim().toLowerCase()}`;
}

function readCooldownRemaining(email) {
  if (!email || typeof window === 'undefined' || !window.sessionStorage) return 0;
  const raw = window.sessionStorage.getItem(storageKeyFor(email));
  const until = Number(raw);
  if (!Number.isFinite(until) || until <= Date.now()) return 0;
  return Math.ceil((until - Date.now()) / 1000);
}

export function setResendCooldown(email, seconds = RESEND_COOLDOWN_SECONDS) {
  if (!email || typeof window === 'undefined' || !window.sessionStorage) return 0;
  const until = Date.now() + seconds * 1000;
  window.sessionStorage.setItem(storageKeyFor(email), String(until));
  return seconds;
}

export function useResendCooldown(email) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const [, setTick] = useState(0);
  const remaining = readCooldownRemaining(cleanEmail);

  useEffect(() => {
    if (remaining <= 0) return undefined;
    const id = window.setInterval(() => {
      setTick((t) => t + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [cleanEmail, remaining]);

  const startCooldown = useCallback(
    (targetEmail = cleanEmail, seconds = RESEND_COOLDOWN_SECONDS) => {
      setResendCooldown(targetEmail, seconds);
      setTick((t) => t + 1);
    },
    [cleanEmail, setTick]
  );

  return { remaining, startCooldown };
}
