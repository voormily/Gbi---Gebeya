/**
 * Admin Registered Accounts Directory (`/admin/users`)
 *
 * Privacy-minimized user directory backed by `admin_list_registered_accounts` (name, email, avatar,
 * role, and status only — omits phones, addresses, and private metadata).
 *
 * Moderation actions:
 * - Active non-admin accounts: two-step "Ban account" modal (confirmation -> required reason + presets).
 * - Banned accounts: "Unban account" button with confirmation modal calling `setUserAccountStatus(..., 'active')`.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import EmptyState from '../../components/common/EmptyState.jsx';
import ErrorBanner from '../../components/common/ErrorBanner.jsx';
import LoadingState from '../../components/common/LoadingState.jsx';
import { listRegisteredAccounts } from '../../services/appealService.js';
import { setUserAccountStatus } from '../../services/sellerService.js';
import { getUserInitials } from '../../utils/roles.js';
import { ROUTES } from '../../utils/routes.js';

const BAN_REASON_PRESETS = [
  'Inappropriate content',
  'Fraudulent or misleading activity',
  'Spam or harassment',
  'Violation of campus marketplace rules',
];

const ROLE_GROUPS = [
  { key: 'admin', label: 'Administrators' },
  { key: 'seller', label: 'Sellers' },
  { key: 'buyer', label: 'Buyers' },
];

export default function AdminUsersPage() {
  const [accounts, setAccounts] = useState([]);
  const [roleFilter, setRoleFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [reloadTick, setReloadTick] = useState(0);

  // Two-step ban modal state: { account, step: 'confirm' | 'reason' }
  const [banModal, setBanModal] = useState(null);
  const [banReason, setBanReason] = useState('');
  const [banReasonError, setBanReasonError] = useState('');
  const [unbanAccount, setUnbanAccount] = useState(null);
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    let active = true;

    async function loadAccounts() {
      setLoading(true);
      const { data, error: loadError } = await listRegisteredAccounts();
      if (!active) return;
      if (loadError) {
        setError(loadError.message);
      } else {
        setAccounts(data ?? []);
      }
      setLoading(false);
    }

    loadAccounts();
    return () => {
      active = false;
    };
  }, [reloadTick]);

  useEffect(() => {
    if (!banModal && !unbanAccount) return undefined;

    function handleKeyDown(event) {
      if (event.key === 'Escape' && !busyId) {
        setBanModal(null);
        setBanReason('');
        setBanReasonError('');
        setUnbanAccount(null);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [banModal, unbanAccount, busyId]);

  const searchMatchedAccounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return accounts;
    return accounts.filter((account) =>
      [account.full_name, account.email, account.role].filter(Boolean).join(' ').toLowerCase().includes(q)
    );
  }, [accounts, searchQuery]);

  const roleCounts = useMemo(() => {
    const counts = {
      all: searchMatchedAccounts.length,
      admin: 0,
      seller: 0,
      buyer: 0,
      banned: 0,
    };
    for (const account of searchMatchedAccounts) {
      const role = account.role || 'buyer';
      if (role === 'admin') counts.admin += 1;
      else if (role === 'seller') counts.seller += 1;
      else counts.buyer += 1;
      if (account.account_status === 'suspended') counts.banned += 1;
    }
    return counts;
  }, [searchMatchedAccounts]);

  const visibleAccounts = useMemo(() => {
    if (roleFilter === 'all') return searchMatchedAccounts;
    if (roleFilter === 'banned') {
      return searchMatchedAccounts.filter((account) => account.account_status === 'suspended');
    }
    return searchMatchedAccounts.filter((account) => (account.role || 'buyer') === roleFilter);
  }, [searchMatchedAccounts, roleFilter]);

  const groupedSections = useMemo(() => {
    if (roleFilter !== 'all') return [];
    return ROLE_GROUPS.map((group) => ({
      ...group,
      items: visibleAccounts.filter((account) => (account.role || 'buyer') === group.key),
    })).filter((group) => group.items.length > 0);
  }, [roleFilter, visibleAccounts]);

  function renderAccountCard(account) {
    const displayName = account.full_name || 'Unnamed User';
    const roleLabel = account.role || 'buyer';
    const isBanned = account.account_status === 'suspended';
    const canBan = !isBanned && roleLabel !== 'admin';

    return (
      <article key={account.id} className="account-card">
        {account.profile_image_url ? (
          <img
            src={account.profile_image_url}
            alt={`${displayName} profile`}
            className="account-avatar account-avatar--lg"
          />
        ) : (
          <span
            className="account-avatar account-avatar--lg account-avatar--initials"
            aria-hidden="true"
          >
            {getUserInitials(account.full_name, account.email)}
          </span>
        )}

        <div className="account-card__body">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <h2 className="account-card__name">{displayName}</h2>
            <span className="meta-pill" style={{ fontSize: 11, textTransform: 'capitalize' }}>
              {roleLabel}
            </span>
          </div>
          <p className="account-card__email">{account.email || 'No email on file'}</p>
        </div>

        <div className="account-card__actions">
          {isBanned ? (
            <>
              <span className="status-pill status-pill--rejected">Banned</span>
              <button
                type="button"
                className="account-card__unban-btn"
                disabled={busyId === account.id}
                onClick={() => openUnbanModal(account)}
              >
                Unban account
              </button>
            </>
          ) : (
            <>
              <span className="status-pill status-pill--active">Active</span>
              {canBan ? (
                <button
                  type="button"
                  className="account-card__ban-btn"
                  onClick={() => openBanModal(account)}
                >
                  Ban account
                </button>
              ) : null}
            </>
          )}
        </div>
      </article>
    );
  }

  function openBanModal(account) {
    setError('');
    setStatusMessage('');
    setBanReason('');
    setBanReasonError('');
    setBanModal({ account, step: 'confirm' });
  }

  function closeBanModal() {
    if (busyId) return;
    setBanModal(null);
    setBanReason('');
    setBanReasonError('');
  }

  function advanceToReasonStep() {
    setBanReasonError('');
    setBanModal((prev) => (prev ? { ...prev, step: 'reason' } : null));
  }

  async function handleConfirmBan(event) {
    event.preventDefault();
    if (!banModal?.account) return;
    const cleanReason = banReason.trim();
    if (cleanReason.length < 3) {
      setBanReasonError('Please enter a ban reason of at least 3 characters.');
      return;
    }

    const target = banModal.account;
    setBusyId(target.id);
    setError('');
    setStatusMessage('');

    const { error: actionError } = await setUserAccountStatus({
      userId: target.id,
      status: 'suspended',
      reason: cleanReason,
    });
    setBusyId(null);

    if (actionError) {
      setBanReasonError(actionError.message);
      return;
    }

    setBanModal(null);
    setBanReason('');
    setBanReasonError('');
    setStatusMessage(
      `Account for "${target.full_name || target.email || 'user'}" has been banned.`
    );
    setReloadTick((t) => t + 1);
  }

  function openUnbanModal(account) {
    setError('');
    setStatusMessage('');
    setUnbanAccount(account);
  }

  function closeUnbanModal() {
    if (busyId) return;
    setUnbanAccount(null);
  }

  async function handleConfirmUnban() {
    if (!unbanAccount) return;
    const target = unbanAccount;
    setBusyId(target.id);
    setError('');
    setStatusMessage('');

    const { error: actionError } = await setUserAccountStatus({
      userId: target.id,
      status: 'active',
    });
    setBusyId(null);

    if (actionError) {
      setUnbanAccount(null);
      setError(actionError.message);
      return;
    }

    setUnbanAccount(null);
    setStatusMessage(
      `Account for "${target.full_name || target.email || 'user'}" has been unbanned.`
    );
    setReloadTick((t) => t + 1);
  }

  return (
    <>
      <section className="page-header">
        <div className="container">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link to={ROUTES.ADMIN}>Admin Dashboard</Link>
            <span aria-hidden="true">/</span>
            <span>Registered Accounts</span>
          </nav>
          <h1>Registered Accounts</h1>
          <p>
            Privacy-focused directory displaying only account names, emails, and profile pictures.
          </p>
        </div>
      </section>

      <section className="page-section container">
        <div className="category-search-bar">
          <div className="category-search-input-wrap">
            <span className="material-symbols-rounded" aria-hidden="true">
              search
            </span>
            <label htmlFor="admin-users-search" className="visually-hidden">
              Search registered accounts
            </label>
            <input
              id="admin-users-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search accounts by name or email..."
            />
          </div>
          {!loading ? (
            <span className="results-count">
              {visibleAccounts.length} of {accounts.length}
            </span>
          ) : null}
        </div>

        <div
          className="filter-pills"
          role="tablist"
          aria-label="Filter accounts by role"
          style={{ marginBottom: 16 }}
        >
          {[
            { value: 'all', label: 'All' },
            { value: 'admin', label: 'Admins' },
            { value: 'seller', label: 'Sellers' },
            { value: 'buyer', label: 'Buyers' },
            { value: 'banned', label: 'Banned' },
          ].map((tab) => (
            <button
              key={tab.value}
              type="button"
              role="tab"
              aria-selected={roleFilter === tab.value}
              className={`filter-pill ${roleFilter === tab.value ? 'active' : ''}`}
              onClick={() => setRoleFilter(tab.value)}
            >
              {tab.label} ({roleCounts[tab.value] || 0})
            </button>
          ))}
        </div>

        <ErrorBanner message={error} onDismiss={() => setError('')} />
        {statusMessage ? (
          <div className="form-status success" role="status">
            {statusMessage}
          </div>
        ) : null}

        {loading ? (
          <LoadingState message="Loading registered accounts..." />
        ) : visibleAccounts.length === 0 ? (
          <EmptyState
            icon="group"
            title={accounts.length === 0 ? 'No registered accounts yet' : 'No matching accounts'}
            description={
              accounts.length === 0
                ? 'Registered GBI Gebeya users will appear here.'
                : 'Try searching with a different name or switching role tabs.'
            }
          />
        ) : roleFilter === 'all' ? (
          <div style={{ display: 'grid', gap: 28 }}>
            {groupedSections.map((group) => (
              <section key={group.key} aria-label={group.label}>
                <h2
                  className="enterprise-section-title"
                  style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}
                >
                  <span>{group.label}</span>
                  <span className="meta-pill" style={{ fontSize: 12 }}>
                    {group.items.length}
                  </span>
                </h2>
                <div className="accounts-grid">{group.items.map(renderAccountCard)}</div>
              </section>
            ))}
          </div>
        ) : (
          <div className="accounts-grid">{visibleAccounts.map(renderAccountCard)}</div>
        )}
      </section>

      {banModal ? (
        <div
          className="confirm-backdrop"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              closeBanModal();
            }
          }}
        >
          {banModal.step === 'confirm' ? (
            <div
              className="confirm-dialog"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="ban-account-confirm-title"
              aria-describedby="ban-account-confirm-desc"
            >
              <div className="confirm-dialog__header">
                <span className="confirm-dialog__icon" aria-hidden="true">
                  <span className="material-symbols-rounded">warning</span>
                </span>
                <div>
                  <h2 id="ban-account-confirm-title" className="confirm-dialog__title">
                    Are you sure, ban this account?
                  </h2>
                  <p id="ban-account-confirm-desc" className="confirm-dialog__message">
                    <strong>{banModal.account.full_name || 'Unnamed User'}</strong>
                    {banModal.account.email ? ` (${banModal.account.email})` : ''} will be locked
                    out and shown the Account Banned screen with a one-time appeal option.
                  </p>
                </div>
              </div>

              <div className="confirm-dialog__actions">
                <button type="button" className="btn btn-sm btn-outline" onClick={closeBanModal}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  onClick={advanceToReasonStep}
                >
                  Ban
                </button>
              </div>
            </div>
          ) : (
            <form
              className="confirm-dialog"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="ban-account-reason-title"
              onSubmit={handleConfirmBan}
            >
              <div className="confirm-dialog__header">
                <span className="confirm-dialog__icon" aria-hidden="true">
                  <span className="material-symbols-rounded">gpp_bad</span>
                </span>
                <div>
                  <h2 id="ban-account-reason-title" className="confirm-dialog__title">
                    Enter ban reason
                  </h2>
                  <p className="confirm-dialog__message">
                    Tell <strong>{banModal.account.full_name || banModal.account.email}</strong> why
                    their account is being banned.
                  </p>
                </div>
              </div>

              <div className="form-stack" style={{ marginTop: 14 }}>
                <div
                  style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}
                  aria-label="Quick ban reasons"
                >
                  {BAN_REASON_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className={`filter-pill filter-pill--sub ${banReason === preset ? 'active' : ''}`}
                      onClick={() => {
                        setBanReason(preset);
                        setBanReasonError('');
                      }}
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                <div className="form-field">
                  <label htmlFor="admin-ban-account-reason">Ban Reason</label>
                  <textarea
                    id="admin-ban-account-reason"
                    rows={3}
                    required
                    minLength={3}
                    maxLength={500}
                    autoFocus
                    value={banReason}
                    onChange={(e) => {
                      setBanReason(e.target.value);
                      if (banReasonError) setBanReasonError('');
                    }}
                    placeholder="e.g. Inappropriate content, fraudulent activity..."
                  />
                  {banReasonError ? (
                    <p className="field-error" role="alert">
                      {banReasonError}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="confirm-dialog__actions">
                <button
                  type="button"
                  className="btn btn-sm btn-outline"
                  disabled={Boolean(busyId)}
                  onClick={closeBanModal}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-sm btn-danger"
                  disabled={Boolean(busyId)}
                >
                  {busyId ? 'Banning...' : 'Ban'}
                </button>
              </div>
            </form>
          )}
        </div>
      ) : null}
      {unbanAccount ? (
        <div
          className="confirm-backdrop"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              closeUnbanModal();
            }
          }}
        >
          <div
            className="confirm-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="unban-account-confirm-title"
            aria-describedby="unban-account-confirm-desc"
          >
            <div className="confirm-dialog__header">
              <span
                className="confirm-dialog__icon"
                aria-hidden="true"
                style={{ background: '#e6f4ec', color: '#173F32' }}
              >
                <span className="material-symbols-rounded">verified_user</span>
              </span>
              <div>
                <h2 id="unban-account-confirm-title" className="confirm-dialog__title">
                  Are you sure, unban this account?
                </h2>
                <p id="unban-account-confirm-desc" className="confirm-dialog__message">
                  <strong>{unbanAccount.full_name || 'Unnamed User'}</strong>
                  {unbanAccount.email ? ` (${unbanAccount.email})` : ''} will be reactivated and
                  able to sign in again immediately.
                </p>
              </div>
            </div>

            <div className="confirm-dialog__actions">
              <button
                type="button"
                className="btn btn-sm btn-outline"
                disabled={Boolean(busyId)}
                onClick={closeUnbanModal}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                disabled={Boolean(busyId)}
                onClick={handleConfirmUnban}
              >
                {busyId === unbanAccount.id ? 'Unbanning...' : 'Unban'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
