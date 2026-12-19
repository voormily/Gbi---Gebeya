import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import EmptyState from '../../components/common/EmptyState.jsx';
import ErrorBanner from '../../components/common/ErrorBanner.jsx';
import LoadingState from '../../components/common/LoadingState.jsx';
import { listSellerApplications, reviewSellerApplication } from '../../services/sellerService.js';
import { ROUTES } from '../../utils/routes.js';

export default function AdminSellersPage() {
  const [applications, setApplications] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [reasons, setReasons] = useState({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;

    async function fetchApplications() {
      const { data, error: fetchError } = await listSellerApplications({
        status: statusFilter || null,
      });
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
  }, [statusFilter, reloadTick]);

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
    setReloadTick((t) => t + 1);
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
        <div className="filter-pills" style={{ marginBottom: 20 }}>
          {[
            { value: '', label: 'All' },
            { value: 'pending', label: 'Pending' },
            { value: 'approved', label: 'Approved' },
            { value: 'rejected', label: 'Rejected' },
          ].map((tab) => (
            <button
              key={tab.label}
              type="button"
              className={`filter-pill ${statusFilter === tab.value ? 'active' : ''}`}
              onClick={() => setStatusFilter(tab.value)}
            >
              {tab.label}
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
          <LoadingState message="Loading seller applications..." />
        ) : applications.length === 0 ? (
          <EmptyState
            icon="how_to_reg"
            title="No seller applications found"
            description="Applications submitted via /sell will appear here for review."
          />
        ) : (
          <div className="manage-list">
            {applications.map((app) => (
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
                    {app.applicant?.email}) · Pickup: <strong>{app.campus_pickup_location}</strong>
                  </p>
                  {app.bio ? (
                    <p style={{ fontSize: 14, marginTop: 4 }}>{app.bio}</p>
                  ) : null}
                  {app.rejection_reason ? (
                    <p style={{ fontSize: 13, color: '#8f1d1d', marginTop: 4 }}>
                      Rejection reason: {app.rejection_reason}
                    </p>
                  ) : null}
                </div>

                <div className="manage-row__actions">
                  <input
                    type="text"
                    placeholder="Rejection reason (optional)"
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
                    onClick={() => handleReview(app.user_id, false)}
                  >
                    Reject
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
