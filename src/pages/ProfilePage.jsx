/**
 * User Profile & Security Settings Page (`/profile`)
 *
 * Lets signed-in users update their name, Ethiopian phone number, campus location, avatar photo
 * (with JPEG/PNG/WebP + 2 MB checks, rollback on save failure, and confirmation-gated removal),
 * and password (with show/hide toggles and current-password verification). Also shows role-specific
 * shortcuts (Admin Dashboard link for admins; Order History & Seller Status for buyers/sellers).
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import ConfirmDialog from '../components/common/ConfirmDialog.jsx';
import ErrorBanner from '../components/common/ErrorBanner.jsx';
import { useAuth } from '../features/auth/useAuth.js';
import { changePassword, updateProfile, updateProfileImage } from '../services/authService.js';
import {
  deleteProfileImage,
  uploadProfileImage,
  validateImageFile,
} from '../services/storageService.js';
import { getUserInitials } from '../utils/roles.js';
import { ROUTES } from '../utils/routes.js';
import { validateEthiopianPhone, validateRequiredText } from '../utils/validation.js';

function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
  placeholder,
  minLength,
  describedBy,
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="form-field">
      <label htmlFor={id}>{label}</label>
      <div className="password-wrap">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          required
          minLength={minLength}
          autoComplete={autoComplete}
          aria-describedby={describedBy}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
        />
        <button
          type="button"
          className="password-toggle"
          aria-pressed={visible}
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          onClick={() => setVisible((prev) => !prev)}
        >
          <span className="material-symbols-outlined" aria-hidden="true">
            {visible ? 'visibility' : 'visibility_off'}
          </span>
        </button>
      </div>
    </div>
  );
}

const SELLER_STATUS_LABELS = {
  none: 'Not Applied',
  pending: 'Pending Review',
  approved: 'Approved',
  rejected: 'Rejected',
};

export default function ProfilePage() {
  const { profile, isAdmin, refreshProfile } = useAuth();

  const [fullName, setFullName] = useState(() => profile?.full_name || '');
  const [phone, setPhone] = useState(() => profile?.phone || '');
  const [campusLocation, setCampusLocation] = useState(() => profile?.campus_location || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileStatus, setProfileStatus] = useState('');
  const [profileError, setProfileError] = useState('');

  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [selectedFileName, setSelectedFileName] = useState('');
  const [avatarStatus, setAvatarStatus] = useState('');
  const [avatarError, setAvatarError] = useState('');
  const [confirmRemoveAvatar, setConfirmRemoveAvatar] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordStatus, setPasswordStatus] = useState('');
  const [passwordError, setPasswordError] = useState('');

  const initials = getUserInitials(profile?.full_name, profile?.email);
  const roleLabel = profile?.role
    ? profile.role.charAt(0).toUpperCase() + profile.role.slice(1)
    : 'Buyer';
  const sellerStatusLabel = SELLER_STATUS_LABELS[profile?.seller_status] || 'Not Applied';

  async function handleAvatarUpload(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    setAvatarError('');
    setAvatarStatus('');
    const validationError = validateImageFile(file);
    if (validationError) {
      setAvatarError(validationError);
      event.target.value = '';
      return;
    }

    const previousUrl = profile?.profile_image_url;
    setUploadingAvatar(true);
    try {
      const { data: uploaded, error: uploadError } = await uploadProfileImage(file);
      if (uploadError || !uploaded?.publicUrl) {
        setSelectedFileName('');
        setAvatarError(
          uploadError?.message || 'Unable to upload your profile photo right now. Please try again.'
        );
        return;
      }

      const { error: saveError } = await updateProfileImage(uploaded.publicUrl);
      if (saveError) {
        await deleteProfileImage(uploaded.path).catch(() => {});
        setSelectedFileName('');
        setAvatarError(saveError.message || 'Unable to save your profile photo. Please try again.');
        return;
      }

      setSelectedFileName(file.name);

      if (previousUrl) {
        await deleteProfileImage(previousUrl).catch(() => {});
      }

      await refreshProfile();
      setAvatarStatus('Profile image updated.');
    } catch {
      setSelectedFileName('');
      setAvatarError('Unable to upload your profile photo right now. Please try again.');
    } finally {
      setUploadingAvatar(false);
      event.target.value = '';
    }
  }

  async function handleAvatarRemove() {
    if (!profile?.profile_image_url) return;
    setAvatarError('');
    setAvatarStatus('');
    setUploadingAvatar(true);

    try {
      const previousUrl = profile.profile_image_url;
      const { error: saveError } = await updateProfileImage(null);
      if (saveError) {
        setAvatarError(saveError.message || 'Unable to remove your profile photo. Please try again.');
        return;
      }

      await deleteProfileImage(previousUrl).catch(() => {});
      setSelectedFileName('');
      await refreshProfile();
      setAvatarStatus('Profile image removed.');
    } catch {
      setAvatarError('Unable to remove your profile photo right now. Please try again.');
    } finally {
      setUploadingAvatar(false);
      setConfirmRemoveAvatar(false);
    }
  }

  async function handleProfileSubmit(event) {
    event.preventDefault();
    setProfileError('');
    setProfileStatus('');

    const nameErr = validateRequiredText(fullName, 'Full name', 2);
    if (nameErr) {
      setProfileError(nameErr);
      return;
    }

    const phoneErr = validateEthiopianPhone(phone, { required: false });
    if (phoneErr) {
      setProfileError(phoneErr);
      return;
    }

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

    const { error } = await changePassword({
      currentPassword,
      newPassword,
      confirmPassword,
    });
    setSavingPassword(false);

    if (error) {
      setPasswordError(error.message);
      return;
    }

    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setPasswordStatus('Password updated successfully.');
  }

  return (
    <section className="enterprise-page container">
      <div className="enterprise-profile-grid">
        <aside className="enterprise-card">
          <h1 className="enterprise-card-title">Account Summary</h1>

          <div className="profile-avatar-card">
            {profile?.profile_image_url ? (
              <img
                src={profile.profile_image_url}
                alt={profile.full_name || 'User profile'}
                className="profile-avatar-img"
              />
            ) : (
              <span className="profile-avatar-fallback" aria-label="Default profile initials">
                {initials}
              </span>
            )}
            <div style={{ minWidth: 0 }}>
              <strong className="enterprise-identity-name">
                {profile?.full_name || 'Campus Member'}
              </strong>
              <p className="text-muted" style={{ fontSize: 13, wordBreak: 'break-word' }}>
                {profile?.email}
              </p>
            </div>
          </div>

          <div className="enterprise-section-divider">
            <span className="enterprise-field-label">Profile Photo</span>

            <ErrorBanner message={avatarError} onDismiss={() => setAvatarError('')} />
            {avatarStatus ? (
              <div className="form-status success" role="status">
                {avatarStatus}
              </div>
            ) : null}

            <label
              htmlFor="profile-avatar-input"
              className="enterprise-dropzone enterprise-dropzone--compact"
            >
              <span className="enterprise-dropzone__sr">Profile Photo: </span>
              <div className="enterprise-dropzone__content">
                <span className="material-symbols-outlined" aria-hidden="true">
                  add_a_photo
                </span>
                <div style={{ minWidth: 0 }}>
                  <p className="enterprise-dropzone__title">
                    {uploadingAvatar
                      ? 'Uploading photo...'
                      : selectedFileName || 'Upload JPEG, PNG, or WebP'}
                  </p>
                  <p className="text-muted" style={{ fontSize: 12 }}>
                    Max 2 MB
                  </p>
                </div>
              </div>
              <span className="enterprise-dropzone__btn">Browse</span>
              <input
                id="profile-avatar-input"
                type="file"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                className="enterprise-dropzone__input"
                onChange={handleAvatarUpload}
                disabled={uploadingAvatar}
              />
            </label>

            {profile?.profile_image_url ? (
              <button
                type="button"
                className="btn btn-sm btn-danger-outline"
                style={{ alignSelf: 'flex-start' }}
                onClick={() => setConfirmRemoveAvatar(true)}
                disabled={uploadingAvatar}
              >
                {uploadingAvatar ? 'Updating...' : 'Remove Photo'}
              </button>
            ) : null}
          </div>

          <div className="enterprise-section-divider">
            <div className="summary-row">
              <span className="text-muted">Role</span>
              <span className="enterprise-badge">{roleLabel}</span>
            </div>
            {!isAdmin ? (
              <div className="summary-row">
                <span className="text-muted">Seller Status</span>
                <span
                  className={`enterprise-badge ${
                    profile?.seller_status === 'rejected' ? 'enterprise-badge--error' : ''
                  }`}
                >
                  {sellerStatusLabel}
                </span>
              </div>
            ) : null}
          </div>

          <div className="enterprise-section-divider">
            {isAdmin ? (
              <>
                <Link to={ROUTES.ADMIN} className="enterprise-btn-primary">
                  Go to Admin Dashboard
                </Link>
                <Link to={ROUTES.ADMIN_SELLERS} className="enterprise-btn-secondary">
                  Review Seller Applications
                </Link>
              </>
            ) : (
              <>
                <Link to={ROUTES.ORDERS} className="enterprise-btn-secondary">
                  My Order History
                </Link>
                <Link to={ROUTES.SELL} className="enterprise-btn-primary">
                  {profile?.seller_status === 'approved'
                    ? 'Seller Onboarding'
                    : 'Apply to Become a Seller'}
                </Link>
              </>
            )}
          </div>
        </aside>

        <div className="enterprise-profile-main">
          <section className="enterprise-card" aria-labelledby="personal-details-heading">
            <header className="enterprise-card-header">
              <h2 id="personal-details-heading" className="enterprise-card-title">
                Personal Details
              </h2>
              <p className="text-muted" style={{ fontSize: 14 }}>
                Update your contact name, phone number, and primary campus location.
              </p>
            </header>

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
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your full name"
                />
              </div>

              <div className="form-grid-2">
                <div className="form-field">
                  <label htmlFor="profile-phone">Phone Number</label>
                  <input
                    id="profile-phone"
                    type="tel"
                    autoComplete="tel"
                    inputMode="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0911223344 or +251911223344"
                    aria-describedby="profile-phone-hint"
                  />
                  <span id="profile-phone-hint" className="text-muted" style={{ fontSize: 12 }}>
                    10 digits starting with 09/07, or 12 digits starting with +251
                  </span>
                </div>

                <div className="form-field">
                  <label htmlFor="profile-campus">Campus Location</label>
                  <input
                    id="profile-campus"
                    type="text"
                    value={campusLocation}
                    onChange={(e) => setCampusLocation(e.target.value)}
                    placeholder="e.g. Main Campus, Dorm Block 4"
                  />
                </div>
              </div>

              <div className="enterprise-actions-row">
                <button type="submit" className="enterprise-btn-primary" disabled={savingProfile}>
                  {savingProfile ? 'Saving...' : 'Save Profile'}
                </button>
              </div>
            </form>
          </section>

          <section className="enterprise-card" aria-labelledby="change-password-heading">
            <header className="enterprise-card-header">
              <h2 id="change-password-heading" className="enterprise-card-title">
                Change Password
              </h2>
              <p className="text-muted" style={{ fontSize: 14 }}>
                Keep your account secure with a strong password.
              </p>
            </header>

            <ErrorBanner message={passwordError} onDismiss={() => setPasswordError('')} />
            {passwordStatus ? (
              <div className="form-status success" role="status">
                {passwordStatus}
              </div>
            ) : null}

            <form className="form-stack" onSubmit={handlePasswordSubmit}>
              <PasswordField
                id="current-password"
                label="Current Password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
                placeholder="Enter current password"
              />

              <div className="form-stack" style={{ gap: 8 }}>
                <div className="form-grid-2">
                  <PasswordField
                    id="new-password"
                    label="New Password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    autoComplete="new-password"
                    placeholder="Enter new password"
                    minLength={8}
                    describedBy="new-password-hint"
                  />

                  <PasswordField
                    id="confirm-new-password"
                    label="Confirm New Password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    autoComplete="new-password"
                    placeholder="Re-enter new password"
                    minLength={8}
                  />
                </div>
                <p id="new-password-hint" className="text-muted" style={{ fontSize: 12 }}>
                  At least 8 characters with letters and numbers
                </p>
              </div>

              <div className="enterprise-actions-row">
                <button type="submit" className="enterprise-btn-primary" disabled={savingPassword}>
                  {savingPassword ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={confirmRemoveAvatar}
        title="Remove profile photo?"
        message="Are you sure you want to remove your profile photo?"
        confirmLabel="Remove Photo"
        busy={uploadingAvatar}
        onConfirm={handleAvatarRemove}
        onCancel={() => setConfirmRemoveAvatar(false)}
      />
    </section>
  );
}