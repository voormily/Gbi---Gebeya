/**
 * Admin Order Oversight Page (`/admin/orders`)
 *
 * Gives administrators visibility across all marketplace orders:
 * - Status filter tabs (All, Pending, Confirmed, Ready/Out for Delivery, Completed, Cancelled) with counts.
 * - Text search (supports `?search=` query param from Seller Activity links).
 * - Expandable order details showing buyer/seller info, fulfillment notes, and cancellation actor metadata.
 * - Lets admins cancel stuck `pending` orders via `<ConfirmDialog />` (restoring product stock atomically).
 */
import { useContext, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import EmptyState from '../../components/common/EmptyState.jsx';
import ErrorBanner from '../../components/common/ErrorBanner.jsx';
import LoadingState from '../../components/common/LoadingState.jsx';
import { listAllOrders, updateOrderStatus } from '../../services/orderService.js';
import { ADMIN_BADGE_EVENT, countUnseenItems, markItemsSeen } from '../../utils/adminBadges.js';
import {
  formatFulfillmentLabel,
  formatOrderStatusLabel,
  formatPrice,
  ORDER_STATUS,
} from '../../utils/roles.js';
import { ROUTES } from '../../utils/routes.js';
import { AuthContext } from '../auth/authContext.js';

const STATUS_TABS = [
  { value: 'all', label: 'All' },
  { value: ORDER_STATUS.PENDING, label: 'Pending' },
  { value: ORDER_STATUS.CONFIRMED, label: 'Confirmed' },
  { value: ORDER_STATUS.READY, label: 'Ready / Out for Delivery' },
  { value: ORDER_STATUS.COMPLETED, label: 'Completed' },
  { value: ORDER_STATUS.CANCELLED, label: 'Cancelled' },
];

export default function AdminOrdersPage() {
  const auth = useContext(AuthContext);
  const adminId = auth?.profile?.id;
  const [searchParams] = useSearchParams();
  const [orders, setOrders] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState(() => searchParams.get('search') || '');
  const [expandedIds, setExpandedIds] = useState(() => new Set());
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [reloadTick, setReloadTick] = useState(0);
  const [badgeTick, setBadgeTick] = useState(0);
  const [pendingCancel, setPendingCancel] = useState(null);

  useEffect(() => {
    const handleBadgeUpdate = () => setBadgeTick((t) => t + 1);
    window.addEventListener(ADMIN_BADGE_EVENT, handleBadgeUpdate);
    return () => window.removeEventListener(ADMIN_BADGE_EVENT, handleBadgeUpdate);
  }, []);

  useEffect(() => {
    let active = true;

    async function fetchOrders() {
      setLoading(true);
      const { data, error: fetchError } = await listAllOrders();
      if (!active) return;
      if (fetchError) {
        setError(fetchError.message);
      } else {
        setOrders(data ?? []);
      }
      setLoading(false);
    }

    fetchOrders();
    return () => {
      active = false;
    };
  }, [reloadTick]);

  const pendingOrderIds = useMemo(
    () => orders.filter((o) => o.status === ORDER_STATUS.PENDING).map((o) => o.id),
    [orders]
  );

  useEffect(() => {
    if (statusFilter === ORDER_STATUS.PENDING && pendingOrderIds.length > 0) {
      markItemsSeen(adminId, 'orders', pendingOrderIds);
    }
  }, [statusFilter, pendingOrderIds, adminId]);

  void badgeTick;
  const unseenPendingCount = countUnseenItems(adminId, 'orders', pendingOrderIds);

  const countsByStatus = useMemo(() => {
    const counts = { all: orders.length };
    for (const order of orders) {
      counts[order.status] = (counts[order.status] || 0) + 1;
    }
    return counts;
  }, [orders]);

  const visibleOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      if (statusFilter !== 'all' && order.status !== statusFilter) return false;
      if (!q) return true;
      const haystack = [
        order.id,
        order.meetup_location,
        order.contact_phone,
        order.note,
        order.buyer?.full_name,
        order.buyer?.email,
        ...(order.items ?? []).flatMap((item) => [
          item.product_title_snapshot,
          item.seller?.store_name,
          item.seller?.full_name,
          item.seller?.email,
        ]),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [orders, statusFilter, searchQuery]);

  function toggleDetails(orderId) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(orderId)) {
        next.delete(orderId);
      } else {
        next.add(orderId);
      }
      return next;
    });
  }

  async function handleConfirmCancel() {
    if (!pendingCancel) return;
    const order = pendingCancel;
    setBusyId(order.id);
    setError('');
    setStatusMessage('');

    const { error: cancelError } = await updateOrderStatus(
      order.id,
      ORDER_STATUS.CANCELLED,
      order.status
    );
    setBusyId(null);
    setPendingCancel(null);

    if (cancelError) {
      setError(cancelError.message);
      return;
    }

    setStatusMessage(
      `Order #${order.id.slice(0, 8)} cancelled and reserved product stock restored.`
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
            <span>Order Oversight</span>
          </nav>
          <h1>Marketplace Orders</h1>
          <p>
            Review orders across buyers and sellers, inspect full fulfillment details, and cancel
            stuck pending orders when needed.
          </p>
        </div>
      </section>

      <section className="page-section container">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 12,
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 16,
          }}
        >
          <div className="filter-pills" role="tablist" aria-label="Filter orders by status">
            {STATUS_TABS.map((tab) => {
              const showBadge = tab.value === ORDER_STATUS.PENDING && unseenPendingCount > 0;
              return (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={statusFilter === tab.value}
                  className={`filter-pill ${statusFilter === tab.value ? 'active' : ''} ${showBadge ? 'btn--badged' : ''}`}
                  onClick={() => setStatusFilter(tab.value)}
                >
                  {tab.label} ({countsByStatus[tab.value] || 0})
                  {showBadge ? (
                    <span className="btn-count-badge" aria-label={`${unseenPendingCount} unviewed`}>
                      {unseenPendingCount}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <input
            type="search"
            className="sort-select"
            placeholder="Search ID, buyer, seller, or item..."
            aria-label="Search marketplace orders"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ minWidth: 260 }}
          />
        </div>

        <ErrorBanner message={error} onDismiss={() => setError('')} />
        {statusMessage ? (
          <div className="form-status success" role="status">
            {statusMessage}
          </div>
        ) : null}

        {loading ? (
          <LoadingState message="Loading marketplace orders..." />
        ) : visibleOrders.length === 0 ? (
          <EmptyState
            icon="receipt_long"
            title={
              orders.length === 0
                ? 'No marketplace orders yet'
                : 'No orders match the current filter'
            }
            description={
              orders.length === 0
                ? 'Orders placed by campus buyers will appear here for oversight and dispute resolution.'
                : 'Try selecting a different status filter or clearing your search.'
            }
          />
        ) : (
          <div className="order-list">
            {visibleOrders.map((order) => {
              const isExpanded = expandedIds.has(order.id);
              const items = order.items ?? [];
              const uniqueSellers = [
                ...new Set(
                  items.map(
                    (item) =>
                      item.seller?.store_name ||
                      item.seller?.full_name ||
                      item.seller?.email ||
                      'Unknown seller'
                  )
                ),
              ];

              return (
                <article key={order.id} className="order-card">
                  <div className="order-card-head">
                    <div>
                      <strong>Order #{order.id.slice(0, 8)}</strong>{' '}
                      <span className="text-muted">
                        · {new Date(order.created_at).toLocaleString()}
                      </span>
                    </div>
                    <span className={`status-pill status-pill--${order.status}`}>
                      {formatOrderStatusLabel(
                        order.status,
                        order.fulfillment_method,
                        order.cancelled_by_role
                      )}
                    </span>
                  </div>

                  <p>
                    Buyer:{' '}
                    <strong>{order.buyer?.full_name || order.buyer?.email || 'Unknown buyer'}</strong>
                    {order.buyer?.email && order.buyer?.full_name
                      ? ` (${order.buyer.email})`
                      : ''}{' '}
                    · Seller(s): <strong>{uniqueSellers.join(', ') || 'None'}</strong>
                  </p>
                  <p>
                    Fulfillment: <strong>{formatFulfillmentLabel(order.fulfillment_method)}</strong>{' '}
                    · Location: <strong>{order.meetup_location}</strong> · Phone:{' '}
                    <strong>{order.contact_phone}</strong>
                  </p>
                  {order.status === ORDER_STATUS.CANCELLED && order.cancellation_reason ? (
                    <p className="cancel-reason-note">
                      <strong>Cancellation reason:</strong> {order.cancellation_reason}
                    </p>
                  ) : null}

                  {isExpanded ? (
                    <div
                      style={{
                        marginTop: 12,
                        paddingTop: 12,
                        borderTop: '1px solid var(--color-border)',
                        display: 'grid',
                        gap: 8,
                      }}
                    >
                      <p className="text-muted" style={{ fontSize: 13 }}>
                        Full Order ID: <code>{order.id}</code>
                        {order.updated_at
                          ? ` · Last updated: ${new Date(order.updated_at).toLocaleString()}`
                          : ''}
                      </p>
                      {order.status === ORDER_STATUS.CANCELLED && order.cancelled_by_role ? (
                        <p style={{ fontSize: 14 }}>
                          Cancelled by:{' '}
                          <strong style={{ textTransform: 'capitalize' }}>
                            {order.cancelled_by_role}
                          </strong>
                          {order.cancelled_at
                            ? ` · ${new Date(order.cancelled_at).toLocaleString()}`
                            : ''}
                        </p>
                      ) : null}
                      {order.note ? (
                        <p style={{ fontSize: 14 }}>
                          Buyer note: <strong>{order.note}</strong>
                        </p>
                      ) : null}

                      <ul style={{ display: 'grid', gap: 6 }}>
                        {items.map((item) => (
                          <li
                            key={item.id}
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              gap: 12,
                              fontSize: 14,
                            }}
                          >
                            <span>
                              <strong>{item.product_title_snapshot}</strong> × {item.quantity}{' '}
                              <span className="text-muted">
                                ({item.seller?.store_name || item.seller?.full_name || 'Seller'}
                                {item.seller?.email ? ` · ${item.seller.email}` : ''})
                              </span>
                            </span>
                            <strong>
                              {formatPrice(Number(item.unit_price_at_purchase) * item.quantity)}
                            </strong>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 10,
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginTop: 14,
                      paddingTop: 12,
                      borderTop: '1px solid var(--color-border)',
                    }}
                  >
                    <strong>Total: {formatPrice(order.total_amount)}</strong>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        aria-expanded={isExpanded}
                        onClick={() => toggleDetails(order.id)}
                      >
                        {isExpanded ? 'Hide Details' : 'Inspect Details'}
                      </button>

                      {order.status === ORDER_STATUS.PENDING ? (
                        <button
                          type="button"
                          className="btn btn-sm btn-danger-outline"
                          disabled={busyId === order.id}
                          onClick={() => setPendingCancel(order)}
                        >
                          {busyId === order.id ? 'Cancelling...' : 'Cancel Pending Order'}
                        </button>
                      ) : null}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(pendingCancel)}
        title="Cancel stuck pending order?"
        message={
          pendingCancel
            ? `Are you sure you want to cancel order #${pendingCancel.id.slice(0, 8)} (${formatPrice(pendingCancel.total_amount)})? Reserved product stock will be restored atomically.`
            : ''
        }
        confirmLabel="Cancel Order"
        busy={Boolean(pendingCancel && busyId === pendingCancel.id)}
        onConfirm={handleConfirmCancel}
        onCancel={() => setPendingCancel(null)}
      />
    </>
  );
}
