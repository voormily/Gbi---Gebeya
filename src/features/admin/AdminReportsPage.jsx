/**
 * Admin Seller & Listing Reports Page (`/admin/reports`)
 *
 * Lets administrators assess buyer-submitted reports about inappropriate listings or sellers:
 * - Status filter tabs (`All`, `Open`, `Under Review`, `Action Taken`, `Dismissed`) with an
 *   unviewed badge on `Open` that clears when the admin opens/views that tab.
 * - Shows reported product link/status, seller store & account status, reporter details, reason,
 *   and optional admin note input.
 * - Actions: mark `Under Review`, `Hide Listing` (sets `products.status = 'moderated'`),
 *   `Ban Seller` (suspends non-admin seller with reason), or `Dismiss`.
 */
import { useContext, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import EmptyState from '../../components/common/EmptyState.jsx';
import ErrorBanner from '../../components/common/ErrorBanner.jsx';
import LoadingState from '../../components/common/LoadingState.jsx';
import { updateProductStatus } from '../../services/productService.js';
import {
  formatReportActionLabel,
  formatReportStatusLabel,
  listSellerReports,
  REPORT_ACTION,
  REPORT_STATUS,
  reviewSellerReport,
} from '../../services/reportService.js';
import { ADMIN_BADGE_EVENT, countUnseenItems, markItemsSeen } from '../../utils/adminBadges.js';
import { productDetailPath, ROUTES } from '../../utils/routes.js';
import { AuthContext } from '../auth/authContext.js';

const FILTER_TABS = [
  { value: 'all', label: 'All' },
  { value: REPORT_STATUS.OPEN, label: 'Open' },
  { value: REPORT_STATUS.UNDER_REVIEW, label: 'Under Review' },
  { value: REPORT_STATUS.ACTION_TAKEN, label: 'Action Taken' },
  { value: REPORT_STATUS.DISMISSED, label: 'Dismissed' },
];

export default function AdminReportsPage() {
  const auth = useContext(AuthContext);
  const adminId = auth?.profile?.id;
  const [reports, setReports] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [adminNotes, setAdminNotes] = useState({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [reloadTick, setReloadTick] = useState(0);
  const [badgeTick, setBadgeTick] = useState(0);
  const [pendingAction, setPendingAction] = useState(null);

  useEffect(() => {
    const handleBadgeUpdate = () => setBadgeTick((t) => t + 1);
    window.addEventListener(ADMIN_BADGE_EVENT, handleBadgeUpdate);
    return () => window.removeEventListener(ADMIN_BADGE_EVENT, handleBadgeUpdate);
  }, []);

  useEffect(() => {
    let active = true;

    async function loadReports() {
      setLoading(true);
      const { data, error: loadError } = await listSellerReports();
      if (!active) return;
      if (loadError) {
        setError(loadError.message);
      } else {
        setReports(data ?? []);
      }
      setLoading(false);
    }

    loadReports();
    return () => {
      active = false;
    };
  }, [reloadTick]);

  const openReportIds = useMemo(
    () => reports.filter((r) => r.status === REPORT_STATUS.OPEN).map((r) => r.id),
    [reports]
  );

  useEffect(() => {
    if (statusFilter === REPORT_STATUS.OPEN && openReportIds.length > 0) {
      markItemsSeen(adminId, 'reports', openReportIds);
    }
  }, [statusFilter, openReportIds, adminId]);

  void badgeTick;
  const unseenOpenCount = countUnseenItems(adminId, 'reports', openReportIds);

  const counts = useMemo(() => {
    const map = { all: reports.length };
    for (const report of reports) {
      map[report.status] = (map[report.status] || 0) + 1;
    }
    return map;
  }, [reports]);

  const visibleReports = useMemo(
    () => (statusFilter === 'all' ? reports : reports.filter((r) => r.status === statusFilter)),
    [reports, statusFilter]
  );

  async function applyAction(report, action) {
    setBusyId(report.id);
    setError('');
    setStatusMessage('');

    if (action === 'restore_listing') {
      const { error: restoreError } = await updateProductStatus(report.product_id, 'active');
      setBusyId(null);
      setPendingAction(null);

      if (restoreError) {
        setError(restoreError.message);
        return;
      }

      setStatusMessage('Listing restored and is now visible in the marketplace again.');
      setReloadTick((t) => t + 1);
      return;
    }

    const { error: reviewError } = await reviewSellerReport({
      reportId: report.id,
      action,
      adminNote: adminNotes[report.id] || '',
    });
    setBusyId(null);
    setPendingAction(null);

    if (reviewError) {
      setError(reviewError.message);
      return;
    }

    const msg =
      action === REPORT_ACTION.BAN_SELLER
        ? 'Seller banned and report marked as action taken.'
        : action === REPORT_ACTION.HIDE_LISTING
          ? 'Listing hidden from marketplace and report marked as action taken.'
          : action === REPORT_ACTION.DISMISS
            ? 'Report dismissed.'
            : 'Report marked as under review.';
    setStatusMessage(msg);
    setReloadTick((t) => t + 1);
  }

  return (
    <>
      <section className="page-header">
        <div className="container">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link to={ROUTES.ADMIN}>Admin Dashboard</Link>
            <span aria-hidden="true">/</span>
            <span>Listing Reports</span>
          </nav>
          <h1>Listing Reports</h1>
          <p>
            Review buyer reports for inappropriate listings. Mark them under review, hide the
            listing, ban the seller, or dismiss the report.
          </p>
        </div>
      </section>

      <section className="page-section container">
        <div
          className="filter-pills"
          role="tablist"
          aria-label="Filter reports by status"
          style={{ marginBottom: 16 }}
        >
          {FILTER_TABS.map((tab) => {
            const showBadge = tab.value === REPORT_STATUS.OPEN && unseenOpenCount > 0;
            return (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={statusFilter === tab.value}
                className={`filter-pill ${statusFilter === tab.value ? 'active' : ''} ${showBadge ? 'btn--badged' : ''}`}
                onClick={() => setStatusFilter(tab.value)}
              >
                {tab.label} ({counts[tab.value] || 0})
                {showBadge ? (
                  <span className="btn-count-badge" aria-label={`${unseenOpenCount} unviewed`}>
                    {unseenOpenCount}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        <ErrorBanner message={error} onDismiss={() => setError('')} />
        {statusMessage ? (
          <div className="form-status success" role="status">
            {statusMessage}
          </div>
        ) : null}

        {loading ? (
          <LoadingState message="Loading listing reports..." />
        ) : visibleReports.length === 0 ? (
          <EmptyState
            icon="flag"
            title={reports.length === 0 ? 'No reports submitted yet' : 'No reports in this filter'}
            description={
              reports.length === 0
                ? 'Reports submitted by buyers from product detail pages will appear here.'
                : 'Try switching to a different status tab.'
            }
          />
        ) : (
          <div className="manage-list">
            {visibleReports.map((report) => {
              const sellerName =
                report.seller_store?.store_name ||
                report.seller?.full_name ||
                report.seller?.email ||
                'Unknown Seller';
              const reporterName =
                report.reporter?.full_name || report.reporter?.email || 'Registered Buyer';
              const listingTitle =
                report.product?.title || report.product_title_snapshot || 'Deleted Listing';
              const isFinalized =
                report.status === REPORT_STATUS.DISMISSED ||
                report.status === REPORT_STATUS.ACTION_TAKEN;
              const pillClass =
                report.status === REPORT_STATUS.ACTION_TAKEN
                  ? 'status-pill--rejected'
                  : report.status === REPORT_STATUS.DISMISSED
                    ? 'status-pill--approved'
                    : report.status === REPORT_STATUS.UNDER_REVIEW
                      ? 'status-pill--ready'
                      : 'status-pill--pending';
              const actionBadge = formatReportActionLabel(report.action_taken);

              return (
                <article key={report.id} className="manage-row">
                  <div style={{ flex: 1, minWidth: 260 }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        flexWrap: 'wrap',
                        marginBottom: 8,
                      }}
                    >
                      <h2 style={{ fontSize: 16 }}>
                        {report.product_id ? (
                          <Link
                            to={productDetailPath(report.product_id)}
                            className="enterprise-link"
                          >
                            {listingTitle}
                          </Link>
                        ) : (
                          listingTitle
                        )}
                      </h2>
                      <span className={`status-pill ${pillClass}`}>
                        {formatReportStatusLabel(report.status)}
                      </span>
                      {actionBadge ? (
                        <span className="status-pill status-pill--rejected">{actionBadge}</span>
                      ) : null}
                      {report.product?.status === 'moderated' ? (
                        <span className="status-pill status-pill--pending">Hidden</span>
                      ) : null}
                    </div>

                    <p
                      style={{
                        fontSize: 13,
                        color: '#8f1d1d',
                        marginBottom: 4,
                        overflowWrap: 'anywhere',
                      }}
                    >
                      <strong>Reason:</strong> {report.reason}
                    </p>
                    {report.details ? (
                      <p style={{ fontSize: 14, marginBottom: 6 }}>
                        <strong>Details:</strong> {report.details}
                      </p>
                    ) : null}
                    <p className="text-muted" style={{ fontSize: 13, marginBottom: 4 }}>
                      Seller: <strong>{sellerName}</strong>
                      {report.seller?.email ? ` (${report.seller.email})` : ''}
                      {report.seller?.account_status === 'suspended' ? ' · Currently Banned' : ''}
                      {' · '}Reported by: <strong>{reporterName}</strong>
                    </p>
                    <p className="text-muted" style={{ fontSize: 12 }}>
                      Submitted: {new Date(report.created_at).toLocaleString()}
                      {report.reviewed_at
                        ? ` · Updated: ${new Date(report.reviewed_at).toLocaleString()}`
                        : ''}
                    </p>
                    {report.admin_note ? (
                      <p style={{ fontSize: 13, marginTop: 6 }}>
                        <strong>Admin note:</strong> {report.admin_note}
                      </p>
                    ) : null}

                    {!isFinalized ? (
                      <div className="form-field" style={{ marginTop: 10, maxWidth: 460 }}>
                        <label htmlFor={`report-note-${report.id}`}>
                          Admin Note / Ban Reason (optional)
                        </label>
                        <input
                          id={`report-note-${report.id}`}
                          type="text"
                          value={adminNotes[report.id] ?? ''}
                          onChange={(e) =>
                            setAdminNotes((prev) => ({ ...prev, [report.id]: e.target.value }))
                          }
                          placeholder="Add context or reason shown to the seller if banned..."
                        />
                      </div>
                    ) : null}
                  </div>

                  {!isFinalized ? (
                    <div className="manage-row__actions">
                      {report.status !== REPORT_STATUS.UNDER_REVIEW ? (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline"
                          disabled={busyId === report.id}
                          onClick={() => applyAction(report, REPORT_ACTION.UNDER_REVIEW)}
                        >
                          Under Review
                        </button>
                      ) : null}
                      {report.product_id && report.product?.status !== 'moderated' ? (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline"
                          disabled={busyId === report.id}
                          onClick={() =>
                            setPendingAction({ report, action: REPORT_ACTION.HIDE_LISTING })
                          }
                        >
                          Hide Listing
                        </button>
                      ) : null}
                      {report.seller?.account_status !== 'suspended' ? (
                        <button
                          type="button"
                          className="btn btn-sm btn-danger-outline"
                          disabled={busyId === report.id}
                          onClick={() =>
                            setPendingAction({ report, action: REPORT_ACTION.BAN_SELLER })
                          }
                        >
                          Ban Seller
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        disabled={busyId === report.id}
                        onClick={() =>
                          setPendingAction({ report, action: REPORT_ACTION.DISMISS })
                        }
                      >
                        Dismiss
                      </button>
                    </div>
                  ) : report.product_id && report.product?.status === 'moderated' ? (
                    <div className="manage-row__actions">
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        disabled={busyId === report.id}
                        onClick={() => setPendingAction({ report, action: 'restore_listing' })}
                      >
                        Restore Listing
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
          pendingAction?.action === 'restore_listing'
            ? 'Restore hidden listing?'
            : pendingAction?.action === REPORT_ACTION.BAN_SELLER
              ? 'Ban reported seller account?'
              : pendingAction?.action === REPORT_ACTION.HIDE_LISTING
                ? 'Hide reported listing?'
                : 'Dismiss this report?'
        }
        message={
          pendingAction?.action === 'restore_listing'
            ? `This will make "${pendingAction.report.product?.title || pendingAction.report.product_title_snapshot || 'this listing'}" visible in the public marketplace again.`
            : pendingAction?.action === REPORT_ACTION.BAN_SELLER
              ? `This will suspend ${pendingAction.report.seller_store?.store_name || pendingAction.report.seller?.full_name || 'this seller'} immediately and show them the Account Banned screen.`
              : pendingAction?.action === REPORT_ACTION.HIDE_LISTING
                ? `This will hide "${pendingAction.report.product?.title || pendingAction.report.product_title_snapshot || 'this listing'}" from the public marketplace.`
                : pendingAction
                  ? 'Mark this report as dismissed without taking action against the listing or seller?'
                  : ''
        }
        confirmLabel={
          pendingAction?.action === 'restore_listing'
            ? 'Restore Listing'
            : pendingAction?.action === REPORT_ACTION.BAN_SELLER
              ? 'Ban Seller'
              : pendingAction?.action === REPORT_ACTION.HIDE_LISTING
                ? 'Hide Listing'
                : 'Dismiss'
        }
        busy={Boolean(pendingAction && busyId === pendingAction.report.id)}
        onConfirm={() =>
          pendingAction && applyAction(pendingAction.report, pendingAction.action)
        }
        onCancel={() => setPendingAction(null)}
      />
    </>
  );
}
