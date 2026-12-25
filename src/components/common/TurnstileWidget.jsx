/**
 * Cloudflare Turnstile CAPTCHA Widget (`TurnstileWidget.jsx`)
 *
 * Lazily loads the Cloudflare Turnstile script once per page, renders an explicit widget instance
 * for `siteKey` + `action`, and cleans it up on unmount.
 *
 * Props: `onVerify(token)` (called with `''` on expire/error/reset), `onExpire`, `onError`,
 * and `resetSignal` (increment to force a widget reset after a failed form submit).
 * Returns `null` when `siteKey` is not configured.
 */
import { useEffect, useRef } from 'react';
import { TURNSTILE_SITE_KEY } from '../../utils/turnstile.js';

const TURNSTILE_SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let scriptLoadPromise = null;

function loadTurnstileScript() {
  if (typeof window === 'undefined') {
    return Promise.resolve(null);
  }
  if (window.turnstile) {
    return Promise.resolve(window.turnstile);
  }
  if (scriptLoadPromise) {
    return scriptLoadPromise;
  }

  scriptLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${TURNSTILE_SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(window.turnstile || null));
      existing.addEventListener('error', () => {
        scriptLoadPromise = null;
        reject(new Error('Failed to load security verification script.'));
      });
      return;
    }

    const script = document.createElement('script');
    script.src = TURNSTILE_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(window.turnstile || null);
    script.onerror = () => {
      scriptLoadPromise = null;
      reject(new Error('Failed to load security verification script.'));
    };
    document.head.appendChild(script);
  });

  return scriptLoadPromise;
}

export default function TurnstileWidget({
  action = 'auth',
  siteKey = TURNSTILE_SITE_KEY,
  resetSignal = 0,
  onVerify,
  onExpire,
  onError,
}) {
  const containerRef = useRef(null);
  const widgetIdRef = useRef(null);
  const callbacksRef = useRef({ onVerify, onExpire, onError });

  useEffect(() => {
    callbacksRef.current = { onVerify, onExpire, onError };
  });

  useEffect(() => {
    if (!siteKey) return undefined;

    let cancelled = false;

    loadTurnstileScript()
      .then((turnstile) => {
        if (cancelled || !turnstile || !containerRef.current) return;
        if (widgetIdRef.current !== null) return;

        widgetIdRef.current = turnstile.render(containerRef.current, {
          sitekey: siteKey,
          action,
          theme: 'light',
          callback: (token) => callbacksRef.current.onVerify?.(token),
          'expired-callback': () => {
            callbacksRef.current.onVerify?.('');
            callbacksRef.current.onExpire?.();
          },
          'error-callback': () => {
            callbacksRef.current.onVerify?.('');
            callbacksRef.current.onError?.('Security check failed to load. Please retry.');
          },
        });
      })
      .catch((err) => {
        if (!cancelled) {
          callbacksRef.current.onVerify?.('');
          callbacksRef.current.onError?.(err.message);
        }
      });

    return () => {
      cancelled = true;
      if (widgetIdRef.current !== null && window.turnstile?.remove) {
        window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
    };
  }, [siteKey, action]);

  useEffect(() => {
    if (!siteKey || resetSignal === 0) return;
    if (widgetIdRef.current !== null && window.turnstile?.reset) {
      window.turnstile.reset(widgetIdRef.current);
    }
    callbacksRef.current.onVerify?.('');
  }, [siteKey, resetSignal]);

  if (!siteKey) return null;

  return (
    <div
      ref={containerRef}
      className="turnstile-slot"
      style={{ display: 'flex', justifyContent: 'center', minHeight: 65 }}
    />
  );
}
