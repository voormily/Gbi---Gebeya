import { useState } from 'react';
import { Link } from 'react-router-dom';
import ErrorBanner from '../components/common/ErrorBanner.jsx';
import { useAuth } from '../features/auth/useAuth.js';
import { changePassword, updateProfile } from '../services/authService.js';
import { ROUTES } from '../utils/routes.js';

export default function ProfilePage() {
  const { profile, refreshProfile } = useAuth();

  const [fullName, setFullName] = useState(() => profile?.full_name || '');
  const [phone, setPhone] = useState(() => profile?.phone || '');
  const [campusLocation, setCampusLocation] = useState(() => profile?.campus_location || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileStatus, setProfileStatus] = useState('');
  const [profileError, setProfileError] = useState('');

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordStatus, setPasswordStatus] = useState('');
  const [passwordError, setPasswordError] = useState('');

  async function handleProfileSubmit(event) {
    event.preventDefault();
    setProfileError('');
    setProfileStatus('');
    setSavingProfile(true);

    const { error } = await updateProfile({ fullName, phone, campusLocation });
    setSavingProfile(false);

    if (error) {
      setProfileError(error.message);
      return;
    }

    await refreshProfile();
    setProfileStatus('Profile updated successfully.');
  }

  async function handlePasswordSubmit(event) {
    event.preventDefault();
    setPasswordError('');
    setPasswordStatus('');
    setSavingPassword(true);

    const { error } = await changePassword({ newPassword, confirmPassword });
    setSavingPassword(false);

    if (error) {
      setPasswordError(error.message);
      return;
    }

    setNewPassword('');
    setConfirmPassword('');
    setPasswordStatus('Password updated successfully.');
  }

  return (
    <>
      <section className="page-header">
        <div className="container">
          <h1>Account Profile</h1>
          <p>Manage your campus contact details, role status, and password.</p>
        </div>
      </section>

      <section className="page-section container">
        <div className="account-grid">
          <aside className="panel">
            <h2>Account Summary</h2>
            <div className="summary-rows" style={{ marginTop: 14 }}>
              <div className="summary-row">
                <span className="text-muted">Email</span>
                <strong>{profile?.email}</strong>
              </div>
              <div className="summary-row">
                <span className="text-muted">Role</span>
                <span className="status-pill status-pill--active">{profile?.role || 'buyer'}</span>
              </div>
              <div className="summary-row">
                <span className="text-muted">Seller Status</span>
                <span className={`status-pill status-pill--${profile?.seller_status || 'none'}`}>
                  {profile?.seller_status || 'none'}
                </span>
              </div>
            </div>

            <div className="summary-actions" style={{ marginTop: 20 }}>
              <Link to={ROUTES.ORDERS} className="btn btn-outline">
                My Order History
              </Link>
              <Link to={ROUTES.SELL} className="btn btn-primary">
                Seller Onboarding
              </Link>
            </div>
          </aside>

          <div className="form-stack">
            <div className="panel">
              <h2>Personal Details</h2>
              <ErrorBanner message={profileError} onDismiss={() => setProfileError('')} />
              {profileStatus ? (
                <div className="form-status success" role="status">
                  {profileStatus}
                </div>
              ) : null}

              <form className="form-stack" onSubmit={handleProfileSubmit}>
                <div className="form-field">
                  <label htmlFor="profile-name">Full Name</label>
                  <input
                    id="profile-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </div>

                <div className="form-grid-2">
                  <div className="form-field">
                    <label htmlFor="profile-phone">Phone Number</label>
                    <input
                      id="profile-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                    />
                  </div>

                  <div className="form-field">
                    <label htmlFor="profile-campus">Campus Location</label>
                    <input
                      id="profile-campus"
                      type="text"
                      value={campusLocation}
                      onChange={(e) => setCampusLocation(e.target.value)}
                    />
                  </div>
                </div>

                <button type="submit" className="btn btn-primary" disabled={savingProfile}>
                  {savingProfile ? 'Saving...' : 'Save Profile'}
                </button>
              </form>
            </div>

            <div className="panel">
              <h2>Change Password</h2>
              <ErrorBanner message={passwordError} onDismiss={() => setPasswordError('')} />
              {passwordStatus ? (
                <div className="form-status success" role="status">
                  {passwordStatus}
                </div>
              ) : null}

              <form className="form-stack" onSubmit={handlePasswordSubmit}>
                <div className="form-grid-2">
                  <div className="form-field">
                    <label htmlFor="new-password">New Password</label>
                    <input
                      id="new-password"
                      type="password"
                      required
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                    />
                  </div>

                  <div className="form-field">
                    <label htmlFor="confirm-new-password">Confirm New Password</label>
                    <input
                      id="confirm-new-password"
                      type="password"
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                    />
                  </div>
                </div>

                <button type="submit" className="btn btn-outline" disabled={savingPassword}>
                  {savingPassword ? 'Updating...' : 'Update Password'}
                </button>
              </form>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
