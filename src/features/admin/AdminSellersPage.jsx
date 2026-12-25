/**
 * Admin Seller Applications & Activity Page (`/admin/sellers`)
 *
 * Manages merchant onboarding reviews and active/suspended seller accounts:
 * - Tabs synced with `?tab=` query param: Pending (default), Archive (Approved/Rejected/Suspended), and All.
 * - Shows per-seller activity metrics (listings, orders, revenue) and links to filtered Admin Orders.
 * - Lets admins open signed URLs for private verification documents (`seller-verification-docs` bucket).
 * - Supports Approve/Reject (required reason + presets + confirmation) and Suspend/Reactivate account actions.
 */
import { useContext, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import EmptyState from '../../components/common/EmptyState.jsx';
import ErrorBanner from '../../components/common/ErrorBanner.jsx';
import LoadingState from '../../components/common/LoadingState.jsx';
import {
  getSellerActivitySummary,
  listSellerApplications,
  reviewSellerApplication,
  setUserAccountStatus,
} from '../../services/sellerService.js';
import { getVerificationDocumentUrl } from '../../services/storageService.js';
import { markItemsSeen } from '../../utils/adminBadges.js';
import { formatPrice } from '../../utils/roles.js';
import { ROUTES } from '../../utils/routes.js';
import { AuthContext } from '../auth/authContext.js';

const REJECTION_PRESETS = [
  'Incomplete pickup details',
  'Duplicate store name',
  'Category currently full',
  'Invalid contact phone',
];

const BAN_REASON_PRESETS = [
  'Fraudulent or misleading listings',
  'Repeated order cancellations',
  'Violation of campus marketplace rules',
  'Unresponsive to buyer disputes',
];

function resolveInitialTab(param) {
  if (param === 'approved' || param === 'rejected' || param === 'all' || param === 'suspended') {
    return { viewMode: param === 'all' ? 'all' : 'archive', archiveFilter: param === 'all' ? 'all' : param };
  }
  if (param === 'archive') {
    return { viewMode: 'archive', archiveFilter: 'all' };
  }
  return { viewMode: 'pending', archiveFilter: 'all' };
}

export default function AdminSellersPage() {
  const auth = useContext(AuthContext);
  const adminId = auth?.profile?.id;
  const [searchParams, setSearchParams] = useSearchParams();
  const { viewMode, archiveFilter } = resolveInitialTab(searchParams.get('tab'));

  const [applications, setApplications] = useState([]);
  const [activityBySeller, setActivityBySeller] = useState({});
  const [reasons, setReasons] = useState({});
  const [banReasons, setBanReasons] = useState({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [reloadTick, setReloadTick] = useState(0);
  const [pendingReject, setPendingReject] = useState(null);
  const [pendingAccountAction, setPendingAccountAction] = useState(null);
  const [openingDocId, setOpeningDocId] = useState(null);

  async function handleOpenVerificationDoc(app) {
    if (!app.verification_doc_path) return;
    setOpeningDocId(app.user_id);
    setError('');
    const { data: signedUrl, error: docError } = await getVerificationDocumentUrl(
      app.verification_doc_path
    );
    setOpeningDocId(null);
    if (docError || !signedUrl) {
      setError(docError?.message || 'Unable to open verification document.');
      return;
    }
    window.open(signedUrl, '_blank', 'noopener,noreferrer');
  }

  useEffect(() => {
    let active = true;

    async function fetchApplications() {
      const [appRes, activityRes] = await Promise.all([
        listSellerApplications({}),
        getSellerActivitySummary(),
      ]);
      if (!active) return;
      if (appRes.error) {
        setError(appRes.error.message);
      } else {
        const list = appRes.data ?? [];
        setApplications(list);
        markItemsSeen(
          adminId,
          'sellers',
          list.filter((a) => a.approval_status === 'pending').map((a) => a.user_id)
        );
      }
      if (!activityRes.error && activityRes.data) {
        setActivityBySeller(activityRes.data);
      }
      setLoading(false);
    }

    fetchApplications();
    return () => {
      active = false;
    };
  }, [reloadTick, adminId]);

  const pendingApplications = applications.filter((app) => app.approval_status === 'pending');
  const archivedApplications = applications.filter(
    (app) => app.approval_status === 'approved' || app.approval_status === 'rejected'
  );
  const suspendedApplications = applications.filter(
    (app) => app.applicant?.account_status === 'suspended'
  );

  const visibleApplications =
    viewMode === 'pending'
      ? pendingApplications
      : viewMode === 'all'
        ? applications
        : archiveFilter === 'suspended'
          ? suspendedApplications
          : archivedApplications.filter((app) =>
              archiveFilter === 'all' ? true : app.approval_status === archiveFilter
            );

  async function handleReview(userId, approve) {
    setBusyId(userId);
    setError('');
    setStatusMessage('');

    const { error: reviewError } = await reviewSellerApplication(userId, {
      approve,
      rejectionReason: approve ? '' : reasons[userId] || '',
    });
    setBusyId(null);

    if (reviewError) {
      setError(reviewError.message);
      return;
    }

    setStatusMessage(approve ? 'Seller application approved.' : 'Seller application rejected.');
    setPendingReject(null);
    setReloadTick((t) => t + 1);
  }

  function requestReject(app) {
    const reason = String(reasons[app.user_id] || '').trim();
    if (!reason) {
      setError('Please enter or select a rejection reason before rejecting an application.');
      return;
    }
    setError('');
    setPendingReject(app);
  }

  function requestSuspend(app) {
    const reason = String(banReasons[app.user_id] || '').trim();
    if (reason.length < 3) {
      setError('Please enter or select a ban/suspension reason (at least 3 characters).');
      return;
    }
    setError('');
    setPendingAccountAction({ app, status: 'suspended', reason });
  }

  function requestReactivate(app) {
    setError('');
    setPendingAccountAction({ app, status: 'active', reason: '' });
  }

  async function handleConfirmAccountAction() {
    if (!pendingAccountAction) return;
    const { app, status, reason } = pendingAccountAction;
    setBusyId(app.user_id);
    setError('');
    setStatusMessage('');

    const { error: actionError } = await setUserAccountStatus({
      userId: app.user_id,
      status,
      reason,
    });
    setBusyId(null);
    setPendingAccountAction(null);

    if (actionError) {
      setError(actionError.message);
      return;
    }

    setStatusMessage(
      status === 'suspended'
        ? `Account for "${app.store_name}" has been suspended.`
        : `Account for "${app.store_name}" has been reactivated.`
    );
    if (status === 'suspended') {
      setBanReasons((prev) => ({ ...prev, [app.user_id]: '' }));
    }
    setReloadTick((t) => t + 1);
  }

  return (
    <>
      <section className="page-header">
        <div className="container">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link to={ROUTES.ADMIN}>Admin Dashboard</Link>
            <span aria-hidden="true">/</span>
            <span>Seller Management</span>
          </nav>
          <h1>Sellers &amp; Applications</h1>
          <p>
            Review pending applications, inspect seller activity, and suspend/ban or reactivate
            accounts with a recorded reason.
          </p>
        </div>
      </section>

      <section className="page-section container">
        <div className="filter-pills" style={{ marginBottom: 16 }}>
          <button
            type="button"
            className={`filter-pill ${viewMode === 'pending' ? 'active' : ''}`}
            onClick={() => setSearchParams({ tab: 'pending' })}
          >
            Pending ({pendingApplications.length})
          </button>
          <button
            type="button"
            className={`filter-pill ${viewMode === 'archive' ? 'active' : ''}`}
            onClick={() => setSearchParams({ tab: 'archive' })}
          >
            Archive ({archivedApplications.length})
          </button>
          <button
            type="button"
            className={`filter-pill ${viewMode === 'all' ? 'active' : ''}`}
            onClick={() => setSearchParams({ tab: 'all' })}
          >
            All ({applications.length})
          </button>
        </div>

        {viewMode === 'archive' ? (
          <div className="filter-pills" style={{ marginBottom: 20 }}>
            {[
              { value: 'all', label: `All Archived (${archivedApplications.length})` },
              {
                value: 'approved',
                label: `Approved (${archivedApplications.filter((a) => a.approval_status === 'approved').length})`,
              },
              {
                value: 'rejected',
                label: `Rejected (${archivedApplications.filter((a) => a.approval_status === 'rejected').length})`,
              },
              { value: 'suspended', label: `Suspended (${suspendedApplications.length})` },
            ].map((tab) => (
              <button
                key={tab.value}
                type="button"
                className={`filter-pill filter-pill--sub ${archiveFilter === tab.value ? 'active' : ''}`}
                onClick={() =>
                  setSearchParams({ tab: tab.value === 'all' ? 'archive' : tab.value })
                }
              >
                {tab.label}
              </button>
            ))}
          </div>
        ) : null}

        <ErrorBanner message={error} onDismiss={() => setError('')} />
        {statusMessage ? (
          <div className="form-status success" role="status">
            {statusMessage}
          </div>
        ) : null}

        {loading ? (
          <LoadingState message="Loading seller applications and activity..." />
        ) : visibleApplications.length === 0 ? (
          <EmptyState
            icon={viewMode === 'pending' ? 'how_to_reg' : 'inventory_2'}
            title={
              viewMode === 'pending'
                ? 'No pending seller applications'
                : archiveFilter === 'suspended'
                  ? 'No suspended seller accounts'
                  : 'No seller records found'
            }
            description={
              viewMode === 'pending'
                ? 'New applications submitted via /sell will appear here for review. Reviewed applications are stored in Archive.'
                : 'Seller records matching this filter will appear here.'
            }
          />
        ) : (
          <div className="manage-list">
            {visibleApplications.map((app) => {
              const isSuspended = app.applicant?.account_status === 'suspended';
              const isPendingApp = app.approval_status === 'pending';
              const stats = activityBySeller[app.user_id] || {
                total_products: 0,
                active_products: 0,
                distinct_orders: 0,
                pending_orders: 0,
                completed_orders: 0,
                cancelled_orders: 0,
                gross_revenue: 0,
              };
              const orderSearchTerm = app.store_name || app.applicant?.email || '';

              return (
                <article key={app.user_id} className="manage-row">
                  <div style={{ flex: 1, minWidth: 260 }}>
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        gap: 8,
                        marginBottom: 6,
                      }}
                    >
                      <h2 style={{ fontSize: 17 }}>{app.store_name}</h2>
                      <span className={`status-pill status-pill--${app.approval_status}`}>
                        {app.approval_status}
                      </span>
                      {isSuspended ? (
                        <span className="status-pill status-pill--rejected">suspended</span>
                      ) : null}
                    </div>
                    <p className="text-muted" style={{ fontSize: 14 }}>
                      Applicant: <strong>{app.applicant?.full_name || 'Unknown'}</strong> (
                      {app.contact_email || app.applicant?.email}) · Pickup:{' '}
                      <strong>{app.campus_pickup_location}</strong>
                      {app.contact_phone ? ` · Phone: ${app.contact_phone}` : ''}
                    </p>
                    {app.business_type || app.primary_category ? (
                      <p className="text-muted" style={{ fontSize: 13, marginTop: 2 }}>
                        {[
                          app.business_type && `Type: ${app.business_type}`,
                          app.primary_category && `Category: ${app.primary_category}`,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    ) : null}
                    {app.reviewed_at ? (
                      <p className="text-muted" style={{ fontSize: 12, marginTop: 2 }}>
                        Reviewed: {new Date(app.reviewed_at).toLocaleString()}
                      </p>
                    ) : null}
                    {app.bio ? <p style={{ fontSize: 14, marginTop: 4 }}>{app.bio}</p> : null}
                    {app.verification_doc_path ? (
                      <div style={{ marginTop: 6 }}>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline"
                          disabled={openingDocId === app.user_id}
                          onClick={() => handleOpenVerificationDoc(app)}
                        >
                          {openingDocId === app.user_id
                            ? 'Opening Document...'
                            : 'View Verification Document'}
                        </button>
                      </div>
                    ) : null}
                    {app.rejection_reason ? (
                      <p style={{ fontSize: 13, color: '#8f1d1d', marginTop: 4 }}>
                        Rejection reason: {app.rejection_reason}
                      </p>
                    ) : null}
                    {isSuspended ? (
                      <p style={{ fontSize: 13, color: '#8f1d1d', marginTop: 4, fontWeight: 600 }}>
                        Ban / Suspension reason:{' '}
                        {app.applicant?.suspension_reason || 'No reason recorded.'}
                        {app.applicant?.suspended_at
                          ? ` (${new Date(app.applicant.suspended_at).toLocaleString()})`
                          : ''}
                      </p>
                    ) : null}

                    <div className="seller-activity-strip" aria-label={`Activity for ${app.store_name}`}>
                      <span>
                        Listings: <strong>{stats.active_products}</strong> active /{' '}
                        {stats.total_products} total
                      </span>
                      <span>·</span>
                      <span>
                        Orders: <strong>{stats.distinct_orders}</strong> ({stats.pending_orders}{' '}
                        pending, {stats.completed_orders} completed, {stats.cancelled_orders}{' '}
                        cancelled)
                      </span>
                      <span>·</span>
                      <span>
                        Revenue: <strong>{formatPrice(stats.gross_revenue)}</strong>
                      </span>
                      {stats.distinct_orders > 0 ? (
                        <Link
                          to={`${ROUTES.ADMIN_ORDERS}?search=${encodeURIComponent(orderSearchTerm)}`}
                          className="enterprise-link"
                          style={{ fontSize: 12, marginLeft: 'auto' }}
                        >
                          View Orders →
                        </Link>
                      ) : null}
                    </div>

                    {isPendingApp ? (
                      <div
                        style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}
                        aria-label="Quick rejection reasons"
                      >
                        {REJECTION_PRESETS.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            className="filter-pill filter-pill--sub"
                            onClick={() =>
                              setReasons((prev) => ({ ...prev, [app.user_id]: preset }))
                            }
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                    ) : !isSuspended ? (
                      <div
                        style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}
                        aria-label="Quick suspension reasons"
                      >
                        {BAN_REASON_PRESETS.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            className="filter-pill filter-pill--sub"
                            onClick={() =>
                              setBanReasons((prev) => ({ ...prev, [app.user_id]: preset }))
                            }
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>

                  <div className="manage-row__actions">
                    {isPendingApp ? (
                      <>
                        <input
                          type="text"
                          placeholder="Rejection reason (required to reject)"
                          aria-label={`Rejection reason for ${app.store_name}`}
                          className="sort-select"
                          value={reasons[app.user_id] || ''}
                          onChange={(e) =>
                            setReasons((prev) => ({ ...prev, [app.user_id]: e.target.value }))
                          }
                        />
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          disabled={busyId === app.user_id}
                          onClick={() => handleReview(app.user_id, true)}
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-danger-outline"
                          disabled={busyId === app.user_id}
                          onClick={() => requestReject(app)}
                        >
                          Reject
                        </button>
                      </>
                    ) : isSuspended ? (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        disabled={busyId === app.user_id}
                        onClick={() => requestReactivate(app)}
                      >
                        Reactivate Account
                      </button>
                    ) : (
                      <>
                        <input
                          type="text"
                          placeholder="Ban / suspension reason (required)"
                          aria-label={`Ban reason for ${app.store_name}`}
                          className="sort-select"
                          value={banReasons[app.user_id] || ''}
                          onChange={(e) =>
                            setBanReasons((prev) => ({ ...prev, [app.user_id]: e.target.value }))
                          }
                        />
                        <button
                          type="button"
                          className="btn btn-sm btn-danger-outline"
                          disabled={busyId === app.user_id}
                          onClick={() => requestSuspend(app)}
                        >
                          Suspend / Ban
                        </button>
                      </>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(pendingReject)}
        title="Reject seller application?"
        message={
          pendingReject
            ? `Are you sure you want to reject "${pendingReject.store_name}" with reason: "${reasons[pendingReject.user_id] || ''}"?`
            : ''
        }
        confirmLabel="Reject Application"
        busy={Boolean(pendingReject && busyId === pendingReject.user_id)}
        onConfirm={() => pendingReject && handleReview(pendingReject.user_id, false)}
        onCancel={() => setPendingReject(null)}
      />

      <ConfirmDialog
        open={Boolean(pendingAccountAction)}
        title={
          pendingAccountAction?.status === 'suspended'
            ? 'Suspend / ban seller account?'
            : 'Reactivate seller account?'
        }
        message={
          pendingAccountAction?.status === 'suspended'
            ? `Suspend "${pendingAccountAction.app.store_name}" with reason: "${pendingAccountAction.reason}"? They will only see the Account Banned screen with a one-time appeal option, and their listings will be hidden immediately.`
            : pendingAccountAction
              ? `Reactivate the account for "${pendingAccountAction.app.store_name}"? They will be able to sign in again.`
              : ''
        }
        confirmLabel={
          pendingAccountAction?.status === 'suspended' ? 'Suspend Account' : 'Reactivate Account'
        }
        busy={Boolean(pendingAccountAction && busyId === pendingAccountAction.app.user_id)}
        onConfirm={handleConfirmAccountAction}
        onCancel={() => setPendingAccountAction(null)}
      />
    </>
  );
}
