/**
 * Forgot Password Page (`/forgot-password`)
 *
 * Lets users request a Supabase password reset email pointing to `/reset-password`.
 * Gated by Cloudflare Turnstile when configured (`isTurnstileConfigured`), and always shows
 * a neutral confirmation message to avoid leaking whether an email is registered.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import ErrorBanner from '../components/common/ErrorBanner.jsx';
import TurnstileWidget from '../components/common/TurnstileWidget.jsx';
import { isTurnstileConfigured } from '../utils/turnstile.js';
import { requestPasswordReset } from '../services/authService.js';
import { ROUTES } from '../utils/routes.js';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [sentMessage, setSentMessage] = useState('');
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaReset, setCaptchaReset] = useState(0);
  const captchaPending = isTurnstileConfigured && !captchaToken;

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSentMessage('');
    if (isTurnstileConfigured && !captchaToken) {
      setError('Please complete the security verification check.');
      return;
    }
    setSubmitting(true);

    const { error: resetError } = await requestPasswordReset({
      email,
      ...(captchaToken ? { captchaToken } : {}),
    });
    setSubmitting(false);
    setCaptchaReset((n) => n + 1);

    if (resetError) {
      setError(resetError.message);
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    setSentMessage(
      `If an account exists for ${cleanEmail}, we sent a password reset link. Check your inbox and spam folder.`
    );
  }

  return (
    <section className="enterprise-page container">
      <div className="enterprise-card enterprise-card--auth">
        <header>
          <h1 className="enterprise-heading">Reset your password</h1>
          <p className="text-muted" style={{ fontSize: 14, marginTop: 8 }}>
            Enter your account email and we&apos;ll send you a link to choose a new password.
          </p>
        </header>

        <ErrorBanner message={error} onDismiss={() => setError('')} />

        {sentMessage ? (
          <div className="form-status success" role="status">
            {sentMessage}
          </div>
        ) : null}

        <form className="form-stack" onSubmit={handleSubmit}>
          <div className="form-field">
            <label htmlFor="forgot-email">Email Address</label>
            <input
              id="forgot-email"
              type="email"
              required
              autoComplete="email"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="example@gmail.com"
            />
          </div>

          <TurnstileWidget
            action="password_reset"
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
            {submitting ? 'Sending link...' : 'Send Reset Link'}
          </button>
        </form>

        <footer className="enterprise-footer-row">
          <span className="text-muted" style={{ fontSize: 14 }}>
            Remembered your password?
          </span>
          <Link to={ROUTES.LOGIN} className="enterprise-link" style={{ fontSize: 14 }}>
            Back to Sign In
          </Link>
        </footer>
      </div>
    </section>
  );
}
