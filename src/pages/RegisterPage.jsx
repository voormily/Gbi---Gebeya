import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import ErrorBanner from '../components/common/ErrorBanner.jsx';
import { useAuth } from '../features/auth/useAuth.js';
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
  const [successMsg, setSuccessMsg] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSuccessMsg('');

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    const { data, error: signUpError } = await signUp({
      email,
      password,
      fullName,
    });
    setSubmitting(false);

    if (signUpError) {
      setError(signUpError.message);
      return;
    }

    if (data?.session) {
      navigate(ROUTES.HOME, { replace: true });
    } else {
      setSuccessMsg(
        'Account created! Please check your email if verification is enabled, or sign in.'
      );
    }
  }

  return (
    <section className="enterprise-page container">
      <div className="enterprise-card enterprise-card--auth">
        <header>
          <h1 className="enterprise-heading">Create your account</h1>
        </header>

        <ErrorBanner message={error} onDismiss={() => setError('')} />

        {successMsg ? (
          <div className="form-status success" role="status">
            {successMsg}
          </div>
        ) : null}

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

          <button type="submit" className="enterprise-btn-primary" disabled={submitting}>
            {submitting ? 'Creating Account...' : 'Create Account'}
          </button>
        </form>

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
