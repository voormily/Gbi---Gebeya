/**
 * Email OTP Verification Page (`/verify-email`)
 *
 * Verifies newly registered email addresses via numeric OTP code (`verifyEmailOtp`),
 * refreshes the user profile on success, and navigates home. Also provides a cooldown-protected
 * "Resend verification code" button backed by `useResendCooldown` (and optional Turnstile token).
 */
import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import ErrorBanner from '../components/common/ErrorBanner.jsx';
import TurnstileWidget from '../components/common/TurnstileWidget.jsx';
import { isTurnstileConfigured } from '../utils/turnstile.js';
import { useAuth } from '../features/auth/useAuth.js';
import { useResendCooldown } from '../hooks/useResendCooldown.js';
import { resendVerificationEmail, verifyEmailOtp } from '../services/authService.js';
import { ROUTES } from '../utils/routes.js';

export default function VerifyEmailPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { refreshProfile } = useAuth();

  const initialEmail = String(
    location.state?.email || searchParams.get('email') || ''
  )
    .trim()
    .toLowerCase();

  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState('');
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaReset, setCaptchaReset] = useState(0);
  const [statusMsg, setStatusMsg] = useState(() =>
    location.state?.fromSignup && initialEmail
      ? `Account created! Enter the verification code sent to ${initialEmail} (check your spam folder too).`
      : ''
  );

  const { remaining, startCooldown } = useResendCooldown(email);

  async function handleVerify(event) {
    event.preventDefault();
    setError('');
    setStatusMsg('');
    setSubmitting(true);

    const { data, error: verifyError } = await verifyEmailOtp({ email, token: code });
    setSubmitting(false);

    if (verifyError) {
      setError(verifyError.message);
      return;
    }

    if (data?.session) {
      await refreshProfile();
      navigate(ROUTES.HOME, { replace: true });
      return;
    }

    setStatusMsg('Email verified! You can now sign in with your account.');
    setCode('');
  }

  async function handleResend() {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || remaining > 0) return;
    if (isTurnstileConfigured && !captchaToken) {
      setError('Please complete the security verification check below before resending.');
      return;
    }

    setResending(true);
    setError('');
    const { error: resendError } = await resendVerificationEmail({
      email: cleanEmail,
      ...(captchaToken ? { captchaToken } : {}),
    });
    setResending(false);
    setCaptchaReset((n) => n + 1);

    if (resendError) {
      setError(resendError.message);
      return;
    }

    startCooldown(cleanEmail);
    setStatusMsg(
      `A new verification code has been sent to ${cleanEmail}. Please check your inbox and spam folder.`
    );
  }

  return (
    <section className="enterprise-page container">
      <div className="enterprise-card enterprise-card--auth">
        <header>
          <h1 className="enterprise-heading">Verify your email</h1>
          <p className="text-muted" style={{ fontSize: 14, marginTop: 8 }}>
            Enter the verification code we emailed you to activate your GBI Gebeya account.
          </p>
        </header>

        <ErrorBanner message={error} onDismiss={() => setError('')} />

        {statusMsg ? (
          <div className="form-status success" role="status">
            {statusMsg}
          </div>
        ) : null}

        <form className="form-stack" onSubmit={handleVerify}>
          <div className="form-field">
            <label htmlFor="verify-email">Email Address</label>
            <input
              id="verify-email"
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
            <label htmlFor="verify-code">Verification Code</label>
            <input
              id="verify-code"
              type="text"
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={10}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              placeholder="Enter code (e.g. 123456)"
              style={{
                fontFamily: 'var(--font-mono)',
                letterSpacing: '0.28em',
                fontSize: '1.15rem',
                textAlign: 'center',
              }}
            />
          </div>

          <button type="submit" className="enterprise-btn-primary" disabled={submitting}>
            {submitting ? 'Verifying...' : 'Verify Email'}
          </button>
        </form>

        <div
          style={{
            marginTop: 16,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <span className="text-muted" style={{ fontSize: 13 }}>
            Didn&apos;t receive a code?
          </span>
          <TurnstileWidget
            action="resend_verification"
            resetSignal={captchaReset}
            onVerify={setCaptchaToken}
            onError={setError}
          />
          <button
            type="button"
            className="enterprise-link"
            disabled={resending || remaining > 0 || !email.trim()}
            onClick={handleResend}
            style={{
              background: 'transparent',
              padding: 0,
              fontSize: 14,
              opacity: resending || remaining > 0 || !email.trim() ? 0.55 : 1,
              cursor: resending || remaining > 0 || !email.trim() ? 'not-allowed' : 'pointer',
            }}
          >
            {resending
              ? 'Sending code...'
              : remaining > 0
                ? `Resend code in ${remaining}s`
                : 'Resend verification code'}
          </button>
        </div>

        <footer className="enterprise-footer-row">
          <Link to={ROUTES.REGISTER} className="enterprise-link" style={{ fontSize: 14 }}>
            Use another email
          </Link>
          <Link to={ROUTES.LOGIN} className="enterprise-link" style={{ fontSize: 14 }}>
            Sign In
          </Link>
        </footer>
      </div>
    </section>
  );
}
