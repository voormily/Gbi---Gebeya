import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ErrorBanner from '../../components/common/ErrorBanner.jsx';
import LoadingState from '../../components/common/LoadingState.jsx';
import { listCategories } from '../../services/categoryService.js';
import { getAdminDashboardMetrics, listSellerApplications } from '../../services/sellerService.js';
import { ROUTES } from '../../utils/routes.js';

export default function AdminDashboardPage() {
  const [applications, setApplications] = useState([]);
  const [categories, setCategories] = useState([]);
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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
          <Link to={ROUTES.ADMIN_SELLERS} className="btn btn-primary btn-sm">
            Review Seller Applications ({pendingCount} pending)
          </Link>
          <Link to={ROUTES.ADMIN_CATEGORIES} className="btn btn-outline btn-sm">
            Manage Categories
          </Link>
          <Link to={ROUTES.ADMIN_ORDERS} className="btn btn-outline btn-sm">
            Order Oversight ({totalOrders} total)
          </Link>
        </div>

        <ErrorBanner message={error} onDismiss={() => setError('')} />

        {loading ? (
          <LoadingState message="Loading platform metrics..." />
        ) : (
          <>
            <div className="dashboard-stats">
              <div className="stat-card">
                <p className="stat-card__label">Total Users</p>
                <p className="stat-card__value">{totalUsers}</p>
              </div>
              <div className="stat-card">
                <p className="stat-card__label">Pending Seller Requests</p>
                <p className="stat-card__value">{pendingCount}</p>
              </div>
              <div className="stat-card">
                <p className="stat-card__label">Approved Campus Sellers</p>
                <p className="stat-card__value">{approvedCount}</p>
              </div>
              <div className="stat-card">
                <p className="stat-card__label">Active Products</p>
                <p className="stat-card__value">{activeProducts}</p>
              </div>
              <div className="stat-card">
                <p className="stat-card__label">Active Categories</p>
                <p className="stat-card__value">{activeCategories}</p>
              </div>
              <div className="stat-card">
                <p className="stat-card__label">Recent Orders (7d)</p>
                <p className="stat-card__value">{recentOrders}</p>
                <p className="stat-card__sub">{totalOrders} total orders</p>
              </div>
            </div>

            <div className="panel">
              <h2>Administration Scope</h2>
              <p className="text-muted">
                This protected Admin Portal covers seller onboarding review (approve/reject),
                product category management, and global order oversight (inspect details and cancel
                stuck pending orders). Comprehensive user suspension UI and product moderation queue
                remain documented as post-MVP extensions.
              </p>
            </div>
          </>
        )}
      </section>
    </>
  );
}
