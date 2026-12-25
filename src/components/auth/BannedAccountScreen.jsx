/**
 * Banned / Suspended Account Screen (`BannedAccountScreen.jsx`)
 *
 * Shown automatically by `MainLayout` whenever `profile.account_status === 'suspended'`.
 * Displays the recorded suspension reason and timestamp, lets the user view or submit their
 * single allowed ban appeal (via `appealService`), shows any admin note/status updates,
 * and provides a Logout button.
 */
import { useEffect, useState } from 'react';
import { useAuth } from '../../features/auth/useAuth.js';
import {
  APPEAL_STATUS,
  formatAppealStatusLabel,
  getMyBanAppeal,
  submitBanAppeal,
} from '../../services/appealService.js';
import ErrorBanner from '../common/ErrorBanner.jsx';

export default function BannedAccountScreen() {
  const { profile, signOut } = useAuth();
  const [appeal, setAppeal] = useState(null);
  const [loadingAppeal, setLoadingAppeal] = useState(true);
  const [showAppealForm, setShowAppealForm] = useState(false);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;

    async function loadAppeal() {
      const { data, error: loadError } = await getMyBanAppeal();
      if (!active) return;
      if (loadError) {
        setError(loadError.message);
      } else {
        setAppeal(data ?? null);
      }
      setLoadingAppeal(false);
    }

    loadAppeal();
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmitAppeal(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);

    const { data, error: submitError } = await submitBanAppeal(message);
    setSubmitting(false);

    if (submitError) {
      setError(submitError.message);
      return;
    }

    setAppeal(data);
    setShowAppealForm(false);
    setMessage('');
    setNotice('Appeal sent to the admin. You will be notified once it has been reviewed.');
  }

  async function handleLogout() {
    setLoggingOut(true);
    await signOut();
    setLoggingOut(false);
  }

  const appealStatusPillClass =
    appeal?.status === APPEAL_STATUS.REJECTED
      ? 'status-pill--rejected'
      : appeal?.status === APPEAL_STATUS.APPROVED
        ? 'status-pill--approved'
        : 'status-pill--pending';

  return (
    <div className="banned-screen">
      <div className="banned-card" role="alertdialog" aria-labelledby="banned-heading">
        <div className="banned-card__icon" aria-hidden="true">
          <span className="material-symbols-rounded">gpp_bad</span>
        </div>

        <h1 id="banned-heading">Account Banned</h1>

        <p className="banned-card__reason">
          {profile?.suspension_reason
            ? profile.suspension_reason
            : 'Your account has been suspended by an administrator for violating GBI Gebeya marketplace guidelines.'}
        </p>

        {profile?.suspended_at ? (
          <p className="text-muted" style={{ fontSize: 13 }}>
            Suspended on {new Date(profile.suspended_at).toLocaleString()}
          </p>
        ) : null}

        <ErrorBanner message={error} onDismiss={() => setError('')} />

        {notice ? (
          <div className="form-status success" role="status">
            {notice}
          </div>
        ) : null}

        {!loadingAppeal && appeal ? (
          <div className="banned-appeal-status">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, flexWrap: 'wrap' }}>
              <strong>Appeal sent to the admin</strong>
              <span className={`status-pill ${appealStatusPillClass}`}>
                {formatAppealStatusLabel(appeal.status)}
              </span>
            </div>
            <p className="text-muted" style={{ fontSize: 13, marginTop: 6 }}>
              Your message: &ldquo;{appeal.message}&rdquo;
            </p>
            {appeal.admin_note ? (
              <p style={{ fontSize: 13, marginTop: 6 }}>
                <strong>Admin note:</strong> {appeal.admin_note}
              </p>
            ) : null}
            <p className="text-muted" style={{ fontSize: 12, marginTop: 6 }}>
              Each banned account can submit only one appeal.
            </p>
          </div>
        ) : null}

        {showAppealForm && !appeal ? (
          <form className="form-stack banned-appeal-form" onSubmit={handleSubmitAppeal}>
            <div className="form-field" style={{ textAlign: 'left' }}>
              <label htmlFor="ban-appeal-message">Explain why your account should be restored</label>
              <textarea
                id="ban-appeal-message"
                rows={4}
                required
                minLength={10}
                maxLength={1000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write a clear explanation for the administrator (you can appeal only once)..."
              />
            </div>
            <div className="banned-card__actions">
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting ? 'Sending Appeal...' : 'Submit Appeal'}
              </button>
              <button
                type="button"
                className="btn btn-outline"
                disabled={submitting}
                onClick={() => {
                  setShowAppealForm(false);
                  setError('');
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <div className="banned-card__actions">
            {!appeal && !loadingAppeal ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setError('');
                  setShowAppealForm(true);
                }}
              >
                Appeal
              </button>
            ) : null}
            <button
              type="button"
              className="btn btn-outline"
              disabled={loggingOut}
              onClick={handleLogout}
            >
              {loggingOut ? 'Logging Out...' : 'Logout'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
