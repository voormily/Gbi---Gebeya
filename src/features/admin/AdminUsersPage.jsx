import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import EmptyState from '../../components/common/EmptyState.jsx';
import ErrorBanner from '../../components/common/ErrorBanner.jsx';
import LoadingState from '../../components/common/LoadingState.jsx';
import { listRegisteredAccounts } from '../../services/appealService.js';
import { getUserInitials } from '../../utils/roles.js';
import { ROUTES } from '../../utils/routes.js';

export default function AdminUsersPage() {
  const [accounts, setAccounts] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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
  }, []);

  const visibleAccounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return accounts;
    return accounts.filter((account) =>
      [account.full_name, account.email].filter(Boolean).join(' ').toLowerCase().includes(q)
    );
  }, [accounts, searchQuery]);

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

        <ErrorBanner message={error} onDismiss={() => setError('')} />

        {loading ? (
          <LoadingState message="Loading registered accounts..." />
        ) : visibleAccounts.length === 0 ? (
          <EmptyState
            icon="group"
            title={accounts.length === 0 ? 'No registered accounts yet' : 'No matching accounts'}
            description={
              accounts.length === 0
                ? 'Registered GBI Gebeya users will appear here.'
                : 'Try searching with a different name or email.'
            }
          />
        ) : (
          <div className="accounts-grid">
            {visibleAccounts.map((account) => {
              const displayName = account.full_name || 'Unnamed User';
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
                    <h2 className="account-card__name">{displayName}</h2>
                    <p className="account-card__email">{account.email || 'No email on file'}</p>
                  </div>

                  {account.account_status === 'suspended' ? (
                    <span className="status-pill status-pill--rejected">Banned</span>
                  ) : (
                    <span className="status-pill status-pill--active">Active</span>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}
