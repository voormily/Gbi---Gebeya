/**
 * Account Registration Page (`/register`)
 *
 * Handles new user sign-up via email/password or Google OAuth (`GoogleSignInButton`), gated by
 * Turnstile CAPTCHA when configured. When email confirmation is required (no immediate session),
 * starts the resend cooldown and navigates to `/verify-email` with the user's email pre-filled.
 */
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import ErrorBanner from '../components/common/ErrorBanner.jsx';
import GoogleSignInButton from '../components/common/GoogleSignInButton.jsx';
import TurnstileWidget from '../components/common/TurnstileWidget.jsx';
import { isTurnstileConfigured } from '../utils/turnstile.js';
import { useAuth } from '../features/auth/useAuth.js';
import { setResendCooldown } from '../hooks/useResendCooldown.js';
import { ROUTES } from '../utils/routes.js';

export default function RegisterPage() {
  const { signUp } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaReset, setCaptchaReset] = useState(0);
  const captchaPending = isTurnstileConfigured && !captchaToken;

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    if (isTurnstileConfigured && !captchaToken) {
      setError('Please complete the security verification check.');
      return;
    }

    setSubmitting(true);
    const { data, error: signUpError } = await signUp({
      email,
      password,
      fullName,
      ...(captchaToken ? { captchaToken } : {}),
    });
    setSubmitting(false);

    if (signUpError) {
      setCaptchaReset((n) => n + 1);
      setError(signUpError.message);
      return;
    }

    if (data?.session) {
      navigate(ROUTES.HOME, { replace: true });
    } else {
      const cleanEmail = email.trim().toLowerCase();
      setResendCooldown(cleanEmail);
      navigate(ROUTES.VERIFY_EMAIL, {
        replace: true,
        state: { email: cleanEmail, fromSignup: true },
      });
    }
  }

  return (
    <section className="enterprise-page container">
      <div className="enterprise-card enterprise-card--auth">
        <header>
          <h1 className="enterprise-heading">Create your account</h1>
        </header>

        <ErrorBanner message={error} onDismiss={() => setError('')} />

        <form className="form-stack" onSubmit={handleSubmit}>
          <div className="form-field">
            <label htmlFor="reg-name">Name</label>
            <input
              id="reg-name"
              type="text"
              required
              autoComplete="name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Enter your full name"
            />
          </div>

          <div className="form-field">
            <label htmlFor="reg-email">Email Address</label>
            <input
              id="reg-email"
              type="email"
              required
              autoComplete="email"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email"
            />
          </div>

          <div className="form-field">
            <label htmlFor="reg-password">Password</label>
            <div className="password-wrap">
              <input
                id="reg-password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter a password"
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

          <div className="form-field">
            <label htmlFor="reg-confirm">Confirm Password</label>
            <input
              id="reg-confirm"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter your password"
            />
          </div>

          <TurnstileWidget
            action="signup"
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
            {submitting ? 'Creating Account...' : 'Create Account'}
          </button>
        </form>

        <GoogleSignInButton
          redirectPath={ROUTES.HOME}
          label="Sign up with Google"
          disabled={submitting || captchaPending}
          onError={setError}
        />

        <footer className="enterprise-footer-row">
          <span className="text-muted" style={{ fontSize: 14 }}>
            Already have an account?
          </span>
          <Link to={ROUTES.LOGIN} className="enterprise-link" style={{ fontSize: 14 }}>
            Sign In
          </Link>
        </footer>
      </div>
    </section>
  );
}
