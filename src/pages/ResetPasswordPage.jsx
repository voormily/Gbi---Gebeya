/**
 * Reset Password Page (`/reset-password`)
 *
 * Target route for Supabase password recovery email links. Listens for an active recovery session
 * (`PASSWORD_RECOVERY` auth event or `getCurrentSession`); shows an expired/invalid link message
 * if none is present, otherwise renders the new password form calling `updatePassword`.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ErrorBanner from '../components/common/ErrorBanner.jsx';
import {
  getCurrentSession,
  onAuthStateChange,
  updatePassword,
} from '../services/authService.js';
import { ROUTES } from '../utils/routes.js';

export default function ResetPasswordPage() {
  const [hasSession, setHasSession] = useState(false);
  const [checking, setChecking] = useState(true);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    let active = true;

    async function checkSession() {
      const { data: session } = await getCurrentSession();
      if (!active) return;
      if (session?.user) {
        setHasSession(true);
      }
      setChecking(false);
    }

    checkSession();

    const { data: listener } = onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'PASSWORD_RECOVERY' || session?.user) {
        setHasSession(true);
        setChecking(false);
      }
    });

    return () => {
      active = false;
      listener?.subscription?.unsubscribe();
    };
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSuccessMsg('');
    setSubmitting(true);

    const { error: updateError } = await updatePassword({ newPassword, confirmPassword });
    setSubmitting(false);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    setNewPassword('');
    setConfirmPassword('');
    setSuccessMsg('Your password has been updated. You can now continue with your new password.');
  }

  return (
    <section className="enterprise-page container">
      <div className="enterprise-card enterprise-card--auth">
        <header>
          <h1 className="enterprise-heading">Set a new password</h1>
        </header>

        <ErrorBanner message={error} onDismiss={() => setError('')} />

        {successMsg ? (
          <div className="form-status success" role="status">
            <p style={{ margin: 0 }}>{successMsg}</p>
            <div style={{ marginTop: 10 }}>
              <Link to={ROUTES.HOME} className="enterprise-link" style={{ fontSize: 14 }}>
                Continue to GBI Gebeya
              </Link>
            </div>
          </div>
        ) : checking ? (
          <p className="text-muted" style={{ fontSize: 14 }}>
            Verifying your reset link...
          </p>
        ) : !hasSession ? (
          <div className="form-status" role="alert">
            <p style={{ margin: 0 }}>
              This password reset link is invalid or has expired. Please request a new one.
            </p>
            <div style={{ marginTop: 10 }}>
              <Link to={ROUTES.FORGOT_PASSWORD} className="enterprise-link" style={{ fontSize: 14 }}>
                Request a new reset link
              </Link>
            </div>
          </div>
        ) : (
          <form className="form-stack" onSubmit={handleSubmit}>
            <div className="form-field">
              <label htmlFor="reset-password">New Password</label>
              <div className="password-wrap">
                <input
                  id="reset-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 8 characters with a letter and number"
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
              <label htmlFor="reset-confirm">Confirm New Password</label>
              <input
                id="reset-confirm"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your new password"
              />
            </div>

            <button type="submit" className="enterprise-btn-primary" disabled={submitting}>
              {submitting ? 'Updating Password...' : 'Update Password'}
            </button>
          </form>
        )}

        <footer className="enterprise-footer-row">
          <span className="text-muted" style={{ fontSize: 14 }}>
            Need to sign in?
          </span>
          <Link to={ROUTES.LOGIN} className="enterprise-link" style={{ fontSize: 14 }}>
            Sign In
          </Link>
        </footer>
      </div>
    </section>
  );
}
