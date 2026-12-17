import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import ErrorBanner from '../components/common/ErrorBanner.jsx';
import { useAuth } from '../features/auth/useAuth.js';
import { ROUTES } from '../utils/routes.js';

export default function LoginPage() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from || ROUTES.HOME;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [helpNote, setHelpNote] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setHelpNote('');
    setSubmitting(true);

    const { error: signInError } = await signIn({ email, password });
    setSubmitting(false);

    if (signInError) {
      setError(signInError.message);
      return;
    }

    navigate(redirectTo, { replace: true });
  }

  return (
    <section className="enterprise-page container">
      <div className="enterprise-card enterprise-card--auth">
        <header>
          <h1 className="enterprise-heading">Sign in to GBI Gebeya</h1>
        </header>

        <ErrorBanner message={error} onDismiss={() => setError('')} />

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
              <button
                type="button"
                className="enterprise-link"
                style={{ background: 'transparent', fontSize: 12 }}
                onClick={() =>
                  setHelpNote('Contact a marketplace administrator if you need a password reset.')
                }
              >
                Forgot password?
              </button>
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

          <button type="submit" className="enterprise-btn-primary" disabled={submitting}>
            {submitting ? 'Signing In...' : 'Sign In'}
          </button>
        </form>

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
