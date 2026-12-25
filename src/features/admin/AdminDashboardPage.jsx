/**
 * Admin Dashboard Page (`/admin`)
 *
 * Displays platform-wide KPIs fetched from `get_admin_dashboard_metrics` (users, pending/approved
 * sellers, active products, active categories, 7-day & total orders) as clickable navigation cards,
 * alongside quick links to Seller Approvals, Categories, Order Oversight, Appeals, and Registered Accounts.
 */
import { useContext, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ErrorBanner from '../../components/common/ErrorBanner.jsx';
import LoadingState from '../../components/common/LoadingState.jsx';
import { listBanAppeals } from '../../services/appealService.js';
import { listCategories } from '../../services/categoryService.js';
import { listAllOrders } from '../../services/orderService.js';
import { listSellerReports } from '../../services/reportService.js';
import { getAdminDashboardMetrics, listSellerApplications } from '../../services/sellerService.js';
import { ADMIN_BADGE_EVENT, countUnseenItems } from '../../utils/adminBadges.js';
import { ROUTES } from '../../utils/routes.js';
import { AuthContext } from '../auth/authContext.js';

export default function AdminDashboardPage() {
  const auth = useContext(AuthContext);
  const adminId = auth?.profile?.id;
  const [applications, setApplications] = useState([]);
  const [categories, setCategories] = useState([]);
  const [pendingOrders, setPendingOrders] = useState([]);
  const [appeals, setAppeals] = useState([]);
  const [reports, setReports] = useState([]);
  const [metrics, setMetrics] = useState(null);
  const [badgeTick, setBadgeTick] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const handleBadgeUpdate = () => setBadgeTick((t) => t + 1);
    window.addEventListener(ADMIN_BADGE_EVENT, handleBadgeUpdate);
    return () => window.removeEventListener(ADMIN_BADGE_EVENT, handleBadgeUpdate);
  }, []);

  useEffect(() => {
    let active = true;

    async function loadAdminSummary() {
      setLoading(true);
      const [appRes, catRes, metricsRes] = await Promise.all([
        listSellerApplications(),
        listCategories({ includeInactive: true }),
        getAdminDashboardMetrics(),
      ]);

      if (!active) return;
      const firstError = appRes.error || catRes.error || metricsRes.error;
      if (firstError) setError(firstError.message);

      setApplications(appRes.data ?? []);
      setCategories(catRes.data ?? []);
      setMetrics(metricsRes.data ?? null);
      setLoading(false);
    }

    loadAdminSummary();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function loadBadgeSources() {
      const [ordersRes, appealsRes, reportsRes] = await Promise.all([
        listAllOrders({ status: 'pending' }),
        listBanAppeals(),
        listSellerReports(),
      ]);
      if (!active) return;
      setPendingOrders(ordersRes.error ? [] : (ordersRes.data ?? []));
      setAppeals(appealsRes.error ? [] : (appealsRes.data ?? []));
      setReports(reportsRes.error ? [] : (reportsRes.data ?? []));
    }

    loadBadgeSources();
    return () => {
      active = false;
    };
  }, []);

  const totalUsers = metrics?.total_users ?? 0;
  const pendingCount =
    metrics?.pending_sellers ?? applications.filter((a) => a.approval_status === 'pending').length;
  const approvedCount =
    metrics?.approved_sellers ??
    applications.filter((a) => a.approval_status === 'approved').length;
  const activeProducts = metrics?.active_products ?? 0;
  const activeCategories =
    metrics?.active_categories ?? categories.filter((c) => c.is_active).length;
  const recentOrders = metrics?.recent_orders_7d ?? 0;
  const totalOrders = metrics?.total_orders ?? 0;

  void badgeTick;
  const unseenSellers = countUnseenItems(
    adminId,
    'sellers',
    applications.filter((a) => a.approval_status === 'pending').map((a) => a.user_id)
  );
  const unseenOrders = countUnseenItems(
    adminId,
    'orders',
    pendingOrders.map((o) => o.id)
  );
  const unseenAppeals = countUnseenItems(
    adminId,
    'appeals',
    appeals.filter((a) => a.status === 'received').map((a) => a.id)
  );
  const unseenReports = countUnseenItems(
    adminId,
    'reports',
    reports.filter((r) => r.status === 'open').map((r) => r.id)
  );

  return (
    <>
      <section className="page-header">
        <div className="container">
          <h1>Administrator Dashboard</h1>
          <p>Review campus seller applications and manage marketplace categories.</p>
        </div>
      </section>

      <section className="page-section container">
        <div className="dashboard-nav">
          <Link to={ROUTES.ADMIN_SELLERS} className="btn btn-primary btn-sm btn--badged">
            Review Seller Applications ({pendingCount} pending)
            {unseenSellers > 0 ? (
              <span className="btn-count-badge" aria-label={`${unseenSellers} unviewed`}>
                {unseenSellers}
              </span>
            ) : null}
          </Link>
          <Link to={ROUTES.ADMIN_CATEGORIES} className="btn btn-outline btn-sm">
            Manage Categories
          </Link>
          <Link to={ROUTES.ADMIN_ORDERS} className="btn btn-outline btn-sm btn--badged">
            Order Oversight ({totalOrders} total)
            {unseenOrders > 0 ? (
              <span className="btn-count-badge" aria-label={`${unseenOrders} unviewed`}>
                {unseenOrders}
              </span>
            ) : null}
          </Link>
          <Link to={ROUTES.ADMIN_APPEALS} className="btn btn-outline btn-sm btn--badged">
            Appeals
            {unseenAppeals > 0 ? (
              <span className="btn-count-badge" aria-label={`${unseenAppeals} unviewed`}>
                {unseenAppeals}
              </span>
            ) : null}
          </Link>
          <Link to={ROUTES.ADMIN_REPORTS} className="btn btn-outline btn-sm btn--badged">
            Listing Reports
            {unseenReports > 0 ? (
              <span className="btn-count-badge" aria-label={`${unseenReports} unviewed`}>
                {unseenReports}
              </span>
            ) : null}
          </Link>
          <Link to={ROUTES.ADMIN_USERS} className="btn btn-outline btn-sm">
            Registered Accounts
          </Link>
        </div>

        <ErrorBanner message={error} onDismiss={() => setError('')} />

        {loading ? (
          <LoadingState message="Loading platform metrics..." />
        ) : (
          <>
            <div className="dashboard-stats">
              <Link to={ROUTES.ADMIN_USERS} className="stat-card stat-card--link">
                <p className="stat-card__label">Total Users</p>
                <p className="stat-card__value">{totalUsers}</p>
                <span className="stat-card__cta">View accounts →</span>
              </Link>
              <Link to={`${ROUTES.ADMIN_SELLERS}?tab=pending`} className="stat-card stat-card--link">
                <p className="stat-card__label">Pending Seller Requests</p>
                <p className="stat-card__value">{pendingCount}</p>
                <span className="stat-card__cta">Review requests →</span>
              </Link>
              <Link to={`${ROUTES.ADMIN_SELLERS}?tab=approved`} className="stat-card stat-card--link">
                <p className="stat-card__label">Approved Campus Sellers</p>
                <p className="stat-card__value">{approvedCount}</p>
                <span className="stat-card__cta">Inspect activity →</span>
              </Link>
              <Link to={ROUTES.PRODUCTS} className="stat-card stat-card--link">
                <p className="stat-card__label">Active Products</p>
                <p className="stat-card__value">{activeProducts}</p>
                <span className="stat-card__cta">Browse catalog →</span>
              </Link>
              <Link to={ROUTES.ADMIN_CATEGORIES} className="stat-card stat-card--link">
                <p className="stat-card__label">Active Categories</p>
                <p className="stat-card__value">{activeCategories}</p>
                <span className="stat-card__cta">Manage categories →</span>
              </Link>
              <Link to={ROUTES.ADMIN_ORDERS} className="stat-card stat-card--link">
                <p className="stat-card__label">Recent Orders (7d)</p>
                <p className="stat-card__value">{recentOrders}</p>
                <p className="stat-card__sub">{totalOrders} total orders</p>
                <span className="stat-card__cta">Inspect orders →</span>
              </Link>
            </div>

            <div className="panel">
              <h2>Administration Scope</h2>
              <p className="text-muted">
                This protected Admin Portal covers seller onboarding review (approve/reject),
                seller activity inspection, account suspension/banning with reason and
                reactivation, one-time ban appeals, privacy-minimized account directory, product
                category management, and global order oversight (inspect details and cancel stuck
                pending orders).
              </p>
            </div>
          </>
        )}
      </section>
    </>
  );
}
