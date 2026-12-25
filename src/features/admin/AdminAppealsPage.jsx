/**
 * Admin Ban Appeals Page (`/admin/appeals`)
 *
 * Lets administrators review one-time appeals submitted by banned users:
 * - Filter tabs: All, Appeal Received, Under Review, Returned (Approved), Rejected.
 * - Displays the user's ban reason snapshot, appeal message, timestamps, and optional admin note input.
 * - Actions: mark "Under Review", "Return Account" (automatically reactivates the profile via RPC),
 *   or "Reject Appeal" (finalizes the single allowed appeal).
 */
import { useContext, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import EmptyState from '../../components/common/EmptyState.jsx';
import ErrorBanner from '../../components/common/ErrorBanner.jsx';
import LoadingState from '../../components/common/LoadingState.jsx';
import {
  APPEAL_STATUS,
  formatAppealStatusLabel,
  listBanAppeals,
  reviewBanAppeal,
} from '../../services/appealService.js';
import { markItemsSeen } from '../../utils/adminBadges.js';
import { getUserInitials } from '../../utils/roles.js';
import { ROUTES } from '../../utils/routes.js';
import { AuthContext } from '../auth/authContext.js';

const FILTER_TABS = [
  { value: 'all', label: 'All' },
  { value: APPEAL_STATUS.RECEIVED, label: 'Appeal Received' },
  { value: APPEAL_STATUS.UNDER_REVIEW, label: 'Under Review' },
  { value: APPEAL_STATUS.APPROVED, label: 'Returned' },
  { value: APPEAL_STATUS.REJECTED, label: 'Rejected' },
];

export default function AdminAppealsPage() {
  const auth = useContext(AuthContext);
  const adminId = auth?.profile?.id;
  const [appeals, setAppeals] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [adminNotes, setAdminNotes] = useState({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [reloadTick, setReloadTick] = useState(0);
  const [pendingAction, setPendingAction] = useState(null);

  useEffect(() => {
    let active = true;

    async function loadAppeals() {
      setLoading(true);
      const { data, error: loadError } = await listBanAppeals();
      if (!active) return;
      if (loadError) {
        setError(loadError.message);
      } else {
        const list = data ?? [];
        setAppeals(list);
        markItemsSeen(
          adminId,
          'appeals',
          list.filter((a) => a.status === APPEAL_STATUS.RECEIVED).map((a) => a.id)
        );
      }
      setLoading(false);
    }

    loadAppeals();
    return () => {
      active = false;
    };
  }, [reloadTick, adminId]);

  const counts = useMemo(() => {
    const map = { all: appeals.length };
    for (const appeal of appeals) {
      map[appeal.status] = (map[appeal.status] || 0) + 1;
    }
    return map;
  }, [appeals]);

  const visibleAppeals = useMemo(
    () =>
      statusFilter === 'all' ? appeals : appeals.filter((appeal) => appeal.status === statusFilter),
    [appeals, statusFilter]
  );

  async function applyStatus(appeal, nextStatus) {
    setBusyId(appeal.id);
    setError('');
    setStatusMessage('');

    const { error: reviewError } = await reviewBanAppeal({
      appealId: appeal.id,
      status: nextStatus,
      adminNote: adminNotes[appeal.id] || '',
    });
    setBusyId(null);
    setPendingAction(null);

    if (reviewError) {
      setError(reviewError.message);
      return;
    }

    const label =
      nextStatus === APPEAL_STATUS.APPROVED
        ? 'Appeal approved and account reactivated.'
        : `Appeal status updated to "${formatAppealStatusLabel(nextStatus)}".`;
    setStatusMessage(label);
    setReloadTick((t) => t + 1);
  }

  return (
    <>
      <section className="page-header">
        <div className="container">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link to={ROUTES.ADMIN}>Admin Dashboard</Link>
            <span aria-hidden="true">/</span>
            <span>Appeals</span>
          </nav>
          <h1>Ban Appeals</h1>
          <p>
            Review one-time appeals submitted by banned accounts. Mark them as under review, return
            (reactivate) the account, or reject the appeal.
          </p>
        </div>
      </section>

      <section className="page-section container">
        <div className="filter-pills" role="tablist" aria-label="Filter appeals by status" style={{ marginBottom: 16 }}>
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              role="tab"
              aria-selected={statusFilter === tab.value}
              className={`filter-pill ${statusFilter === tab.value ? 'active' : ''}`}
              onClick={() => setStatusFilter(tab.value)}
            >
              {tab.label} ({counts[tab.value] || 0})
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
          <LoadingState message="Loading ban appeals..." />
        ) : visibleAppeals.length === 0 ? (
          <EmptyState
            icon="gavel"
            title={appeals.length === 0 ? 'No appeals submitted yet' : 'No appeals in this filter'}
            description={
              appeals.length === 0
                ? 'One-time appeals submitted by suspended users will appear here for review.'
                : 'Try switching to a different status tab.'
            }
          />
        ) : (
          <div className="manage-list">
            {visibleAppeals.map((appeal) => {
              const displayName = appeal.user?.full_name || appeal.user?.email || 'Registered User';
              const pillClass =
                appeal.status === APPEAL_STATUS.APPROVED
                  ? 'status-pill--approved'
                  : appeal.status === APPEAL_STATUS.REJECTED
                    ? 'status-pill--rejected'
                    : appeal.status === APPEAL_STATUS.UNDER_REVIEW
                      ? 'status-pill--ready'
                      : 'status-pill--pending';
              const isFinalized =
                appeal.status === APPEAL_STATUS.APPROVED ||
                appeal.status === APPEAL_STATUS.REJECTED;

              return (
                <article key={appeal.id} className="manage-row">
                  <div style={{ flex: 1, minWidth: 260 }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                        flexWrap: 'wrap',
                        marginBottom: 8,
                      }}
                    >
                      {appeal.user?.profile_image_url ? (
                        <img
                          src={appeal.user.profile_image_url}
                          alt=""
                          className="account-avatar"
                        />
                      ) : (
                        <span className="account-avatar account-avatar--initials" aria-hidden="true">
                          {getUserInitials(appeal.user?.full_name, appeal.user?.email)}
                        </span>
                      )}
                      <div>
                        <h2 style={{ fontSize: 16 }}>{displayName}</h2>
                        {appeal.user?.email ? (
                          <p className="text-muted" style={{ fontSize: 13 }}>
                            {appeal.user.email}
                          </p>
                        ) : null}
                      </div>
                      <span className={`status-pill ${pillClass}`}>
                        {formatAppealStatusLabel(appeal.status)}
                      </span>
                    </div>

                    <p style={{ fontSize: 13, color: '#8f1d1d', marginBottom: 4 }}>
                      <strong>Ban reason:</strong>{' '}
                      {appeal.suspension_reason_snapshot ||
                        appeal.user?.suspension_reason ||
                        'No reason recorded.'}
                    </p>
                    <p style={{ fontSize: 14, marginBottom: 6 }}>
                      <strong>Appeal message:</strong> {appeal.message}
                    </p>
                    <p className="text-muted" style={{ fontSize: 12 }}>
                      Submitted: {new Date(appeal.created_at).toLocaleString()}
                      {appeal.reviewed_at
                        ? ` · Updated: ${new Date(appeal.reviewed_at).toLocaleString()}`
                        : ''}
                    </p>
                    {appeal.admin_note ? (
                      <p style={{ fontSize: 13, marginTop: 6 }}>
                        <strong>Admin note:</strong> {appeal.admin_note}
                      </p>
                    ) : null}

                    {!isFinalized ? (
                      <div className="form-field" style={{ marginTop: 10, maxWidth: 460 }}>
                        <label htmlFor={`appeal-note-${appeal.id}`}>Admin Note (optional)</label>
                        <input
                          id={`appeal-note-${appeal.id}`}
                          type="text"
                          value={adminNotes[appeal.id] ?? ''}
                          onChange={(e) =>
                            setAdminNotes((prev) => ({ ...prev, [appeal.id]: e.target.value }))
                          }
                          placeholder="Add context visible to the user..."
                        />
                      </div>
                    ) : null}
                  </div>

                  {!isFinalized ? (
                    <div className="manage-row__actions">
                      {appeal.status !== APPEAL_STATUS.UNDER_REVIEW ? (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline"
                          disabled={busyId === appeal.id}
                          onClick={() => applyStatus(appeal, APPEAL_STATUS.UNDER_REVIEW)}
                        >
                          Under Review
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        disabled={busyId === appeal.id}
                        onClick={() =>
                          setPendingAction({ appeal, nextStatus: APPEAL_STATUS.APPROVED })
                        }
                      >
                        Return Account
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-danger-outline"
                        disabled={busyId === appeal.id}
                        onClick={() =>
                          setPendingAction({ appeal, nextStatus: APPEAL_STATUS.REJECTED })
                        }
                      >
                        Reject Appeal
                      </button>
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={
          pendingAction?.nextStatus === APPEAL_STATUS.APPROVED
            ? 'Approve appeal & return account?'
            : 'Reject ban appeal?'
        }
        message={
          pendingAction?.nextStatus === APPEAL_STATUS.APPROVED
            ? `This will reactivate ${pendingAction.appeal.user?.full_name || pendingAction.appeal.user?.email || 'this user'}'s account immediately.`
            : pendingAction
              ? `Reject the one-time appeal from ${pendingAction.appeal.user?.full_name || pendingAction.appeal.user?.email || 'this user'}? They cannot submit another appeal.`
              : ''
        }
        confirmLabel={
          pendingAction?.nextStatus === APPEAL_STATUS.APPROVED ? 'Return Account' : 'Reject Appeal'
        }
        busy={Boolean(pendingAction && busyId === pendingAction.appeal.id)}
        onConfirm={() =>
          pendingAction && applyStatus(pendingAction.appeal, pendingAction.nextStatus)
        }
        onCancel={() => setPendingAction(null)}
      />
    </>
  );
}
