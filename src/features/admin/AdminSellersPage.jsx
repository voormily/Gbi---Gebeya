import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import EmptyState from '../../components/common/EmptyState.jsx';
import ErrorBanner from '../../components/common/ErrorBanner.jsx';
import LoadingState from '../../components/common/LoadingState.jsx';
import { listSellerApplications, reviewSellerApplication } from '../../services/sellerService.js';
import { ROUTES } from '../../utils/routes.js';

const REJECTION_PRESETS = [
  'Incomplete pickup details',
  'Duplicate store name',
  'Category currently full',
  'Invalid contact phone',
];

export default function AdminSellersPage() {
  const [applications, setApplications] = useState([]);
  const [viewMode, setViewMode] = useState('pending');
  const [archiveFilter, setArchiveFilter] = useState('all');
  const [reasons, setReasons] = useState({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [reloadTick, setReloadTick] = useState(0);
  const [pendingReject, setPendingReject] = useState(null);

  useEffect(() => {
    let active = true;

    async function fetchApplications() {
      const { data, error: fetchError } = await listSellerApplications({});
      if (!active) return;
      if (fetchError) {
        setError(fetchError.message);
      } else {
        setApplications(data ?? []);
      }
      setLoading(false);
    }

    fetchApplications();
    return () => {
      active = false;
    };
  }, [reloadTick]);

  const pendingApplications = applications.filter((app) => app.approval_status === 'pending');
  const archivedApplications = applications.filter(
    (app) => app.approval_status === 'approved' || app.approval_status === 'rejected'
  );
  const visibleApplications =
    viewMode === 'pending'
      ? pendingApplications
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

  return (
    <>
      <section className="page-header">
        <div className="container">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link to={ROUTES.ADMIN}>Admin Dashboard</Link>
            <span aria-hidden="true">/</span>
            <span>Seller Approvals</span>
          </nav>
          <h1>Seller Applications</h1>
          <p>Approve eligible student sellers or reject applications with a clear reason.</p>
        </div>
      </section>

      <section className="page-section container">
        <div className="filter-pills" style={{ marginBottom: 16 }}>
          <button
            type="button"
            className={`filter-pill ${viewMode === 'pending' ? 'active' : ''}`}
            onClick={() => setViewMode('pending')}
          >
            Pending ({pendingApplications.length})
          </button>
          <button
            type="button"
            className={`filter-pill ${viewMode === 'archive' ? 'active' : ''}`}
            onClick={() => setViewMode('archive')}
          >
            Archive ({archivedApplications.length})
          </button>
        </div>

        {viewMode === 'archive' ? (
          <div className="filter-pills" style={{ marginBottom: 20 }}>
            {[
              { value: 'all', label: 'All Archived' },
              { value: 'approved', label: 'Approved' },
              { value: 'rejected', label: 'Rejected' },
            ].map((tab) => (
              <button
                key={tab.value}
                type="button"
                className={`filter-pill filter-pill--sub ${archiveFilter === tab.value ? 'active' : ''}`}
                onClick={() => setArchiveFilter(tab.value)}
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
          <LoadingState message="Loading seller applications..." />
        ) : visibleApplications.length === 0 ? (
          <EmptyState
            icon={viewMode === 'pending' ? 'how_to_reg' : 'inventory_2'}
            title={
              viewMode === 'pending'
                ? 'No pending seller applications'
                : 'No archived seller applications'
            }
            description={
              viewMode === 'pending'
                ? 'New applications submitted via /sell will appear here for review. Reviewed applications are stored in Archive.'
                : 'Approved and rejected merchant applications will appear here.'
            }
          />
        ) : (
          <div className="manage-list">
            {visibleApplications.map((app) => (
              <article key={app.user_id} className="manage-row">
                <div style={{ flex: 1, minWidth: 240 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                    <h2 style={{ fontSize: 17 }}>{app.store_name}</h2>
                    <span className={`status-pill status-pill--${app.approval_status}`}>
                      {app.approval_status}
                    </span>
                  </div>
                  <p className="text-muted" style={{ fontSize: 14 }}>
                    Applicant: <strong>{app.applicant?.full_name || 'Unknown'}</strong> (
                    {app.contact_email || app.applicant?.email}) · Pickup:{' '}
                    <strong>{app.campus_pickup_location}</strong>
                    {app.contact_phone ? ` · Phone: ${app.contact_phone}` : ''}
                  </p>
                  {app.business_type || app.primary_category ? (
                    <p className="text-muted" style={{ fontSize: 13, marginTop: 2 }}>
                      {[app.business_type && `Type: ${app.business_type}`, app.primary_category && `Category: ${app.primary_category}`]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  ) : null}
                  {app.reviewed_at ? (
                    <p className="text-muted" style={{ fontSize: 12, marginTop: 2 }}>
                      Reviewed: {new Date(app.reviewed_at).toLocaleString()}
                    </p>
                  ) : null}
                  {app.bio ? (
                    <p style={{ fontSize: 14, marginTop: 4 }}>{app.bio}</p>
                  ) : null}
                  {app.rejection_reason ? (
                    <p style={{ fontSize: 13, color: '#8f1d1d', marginTop: 4 }}>
                      Rejection reason: {app.rejection_reason}
                    </p>
                  ) : null}
                  {viewMode === 'pending' ? (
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
                  ) : null}
                </div>

                <div className="manage-row__actions">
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
                </div>
              </article>
            ))}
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
    </>
  );
}
