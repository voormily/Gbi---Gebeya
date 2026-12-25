/**
 * Sign-In Page (`/login`)
 *
 * Supports email/password sign-in and Google OAuth (`GoogleSignInButton`), both gated by Turnstile
 * CAPTCHA when configured. Links to `/forgot-password` and `/register`. If sign-in fails with
 * `email_not_confirmed`, reveals a link to `/verify-email` plus a cooldown-protected resend button.
 */
import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import ErrorBanner from '../components/common/ErrorBanner.jsx';
import GoogleSignInButton from '../components/common/GoogleSignInButton.jsx';
import TurnstileWidget from '../components/common/TurnstileWidget.jsx';
import { isTurnstileConfigured } from '../utils/turnstile.js';
import { useAuth } from '../features/auth/useAuth.js';
import { useResendCooldown } from '../hooks/useResendCooldown.js';
import { resendVerificationEmail } from '../services/authService.js';
import { ROUTES } from '../utils/routes.js';

export default function LoginPage() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [unconfirmedEmail, setUnconfirmedEmail] = useState('');
  const [error, setError] = useState('');
  const [helpNote, setHelpNote] = useState('');
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaReset, setCaptchaReset] = useState(0);
  const { remaining, startCooldown } = useResendCooldown(unconfirmedEmail);
  const captchaPending = isTurnstileConfigured && !captchaToken;

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setHelpNote('');
    setUnconfirmedEmail('');

    if (isTurnstileConfigured && !captchaToken) {
      setError('Please complete the security verification check.');
      return;
    }

    setSubmitting(true);

    const { data, error: signInError } = await signIn({
      email,
      password,
      ...(captchaToken ? { captchaToken } : {}),
    });
    setSubmitting(false);

    if (signInError) {
      setCaptchaReset((n) => n + 1);
      setError(signInError.message);
      if (
        signInError.code === 'email_not_confirmed' ||
        /email not confirmed/i.test(signInError.message || '')
      ) {
        setUnconfirmedEmail(email.trim().toLowerCase());
      }
      return;
    }

    const signedInAsAdmin =
      data?.profile?.role === 'admin' && data?.profile?.account_status === 'active';
    const nextPath = location.state?.from || (signedInAsAdmin ? ROUTES.ADMIN : ROUTES.HOME);
    navigate(nextPath, { replace: true });
  }

  async function handleResend() {
    if (!unconfirmedEmail || remaining > 0) return;
    if (isTurnstileConfigured && !captchaToken) {
      setError('Please complete the security verification check below before resending.');
      return;
    }
    setResending(true);
    setError('');
    const { error: resendError } = await resendVerificationEmail({
      email: unconfirmedEmail,
      ...(captchaToken ? { captchaToken } : {}),
    });
    setResending(false);
    setCaptchaReset((n) => n + 1);

    if (resendError) {
      setError(resendError.message);
      return;
    }

    startCooldown(unconfirmedEmail);
    setHelpNote(
      `Verification code resent to ${unconfirmedEmail}. Please check your inbox and spam folder.`
    );
  }

  return (
    <section className="enterprise-page container">
      <div className="enterprise-card enterprise-card--auth">
        <header>
          <h1 className="enterprise-heading">Sign in to GBI Gebeya</h1>
        </header>

        <ErrorBanner message={error} onDismiss={() => setError('')} />

        {unconfirmedEmail ? (
          <div style={{ marginBottom: 12, display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
            <Link
              to={`${ROUTES.VERIFY_EMAIL}?email=${encodeURIComponent(unconfirmedEmail)}`}
              state={{ email: unconfirmedEmail }}
              className="enterprise-link"
              style={{ fontSize: 13 }}
            >
              Enter verification code
            </Link>
            <button
              type="button"
              className="enterprise-link"
              disabled={resending || remaining > 0 || captchaPending}
              onClick={handleResend}
              style={{
                background: 'transparent',
                padding: 0,
                fontSize: 13,
                opacity: resending || remaining > 0 || captchaPending ? 0.55 : 1,
                cursor: resending || remaining > 0 || captchaPending ? 'not-allowed' : 'pointer',
              }}
            >
              {resending
                ? 'Sending verification code...'
                : remaining > 0
                  ? `Resend code in ${remaining}s`
                  : 'Resend verification code'}
            </button>
          </div>
        ) : null}

        {helpNote ? (
          <div className="form-status success" role="status">
            {helpNote}
          </div>
        ) : null}

        <form className="form-stack" onSubmit={handleSubmit}>
          <div className="form-field">
            <label htmlFor="login-email">Email Address</label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="example@gmail.com"
            />
          </div>

          <div className="form-field">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label htmlFor="login-password">Password</label>
              <Link to={ROUTES.FORGOT_PASSWORD} className="enterprise-link" style={{ fontSize: 12 }}>
                Forgot password?
              </Link>
            </div>
            <div className="password-wrap">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
              />
              <button
                type="button"
                className="password-toggle"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((prev) => !prev)}
              >
                <span className="material-symbols-outlined" aria-hidden="true">
                  {showPassword ? 'visibility' : 'visibility_off'}
                </span>
              </button>
            </div>
          </div>

          <TurnstileWidget
            action="login"
            resetSignal={captchaReset}
            onVerify={setCaptchaToken}
            onError={setError}
          />
          {captchaPending ? (
            <p className="text-muted" style={{ fontSize: 12, textAlign: 'center', margin: 0 }}>
              Complete the security check above to continue.
            </p>
          ) : null}

          <button
            type="submit"
            className="enterprise-btn-primary"
            disabled={submitting || captchaPending}
          >
            {submitting ? 'Signing In...' : 'Sign In'}
          </button>
        </form>

        <GoogleSignInButton
          redirectPath={location.state?.from || ROUTES.HOME}
          disabled={submitting || captchaPending}
          onError={setError}
        />

        <footer className="enterprise-footer-row">
          <span className="text-muted" style={{ fontSize: 14 }}>
            New to GBI Gebeya?
          </span>
          <Link to={ROUTES.REGISTER} className="enterprise-link" style={{ fontSize: 14 }}>
            Create Account
          </Link>
        </footer>
      </div>
    </section>
  );
}
