/**
 * Buyer Order History Page (`/orders`)
 *
 * Lists the signed-in buyer's past and active orders with status pills (including who cancelled
 * and any seller cancellation reason), fulfillment details, line items, and a confirmation-gated
 * "Cancel Order" action for `pending` orders (`cancelPendingOrder` restores reserved stock).
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ConfirmDialog from '../components/common/ConfirmDialog.jsx';
import EmptyState from '../components/common/EmptyState.jsx';
import ErrorBanner from '../components/common/ErrorBanner.jsx';
import LoadingState from '../components/common/LoadingState.jsx';
import { cancelPendingOrder, listBuyerOrders } from '../services/orderService.js';
import { formatFulfillmentLabel, formatOrderStatusLabel, formatPrice } from '../utils/roles.js';
import { ROUTES } from '../utils/routes.js';

export default function OrdersPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState(null);
  const [error, setError] = useState('');
  const [reloadTick, setReloadTick] = useState(0);
  const [pendingCancelId, setPendingCancelId] = useState(null);

  useEffect(() => {
    let active = true;

    async function fetchOrders() {
      const { data, error: fetchError } = await listBuyerOrders();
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

  async function handleCancel(orderId) {
    setCancellingId(orderId);
    setError('');
    const { error: cancelError } = await cancelPendingOrder(orderId);
    setCancellingId(null);

    if (cancelError) {
      setError(cancelError.message);
      return;
    }

    setReloadTick((t) => t + 1);
  }

  async function handleConfirmCancel() {
    if (!pendingCancelId) return;
    const orderId = pendingCancelId;
    await handleCancel(orderId);
    setPendingCancelId(null);
  }

  return (
    <>
      <section className="page-header">
        <div className="container">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link to={ROUTES.HOME}>Home</Link>
            <span aria-hidden="true">/</span>
            <span>Order History</span>
          </nav>
          <h1>Your Orders</h1>
          <p>Track persistent orders placed on GBI Gebeya.</p>
        </div>
      </section>

      <section className="page-section container">
        <ErrorBanner message={error} onDismiss={() => setError('')} />

        {loading ? (
          <LoadingState message="Loading your order history..." />
        ) : orders.length === 0 ? (
          <EmptyState
            icon="receipt_long"
            title="No orders yet"
            description="Orders you place at checkout will appear here with full item details."
            actionLabel="Browse Marketplace"
            actionTo={ROUTES.PRODUCTS}
          />
        ) : (
          <div className="order-list">
            {orders.map((order) => (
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
                  Fulfillment: <strong>{formatFulfillmentLabel(order.fulfillment_method)}</strong> ·
                  Location: <strong>{order.meetup_location}</strong> · Phone:{' '}
                  <strong>{order.contact_phone}</strong>
                </p>
                {order.note ? <p>Note: {order.note}</p> : null}
                {order.status === 'cancelled' && order.cancellation_reason ? (
                  <p className="cancel-reason-note">
                    <strong>Cancellation reason:</strong> {order.cancellation_reason}
                  </p>
                ) : null}

                <ul style={{ marginTop: 12, display: 'grid', gap: 6 }}>
                  {(order.items ?? []).map((item) => (
                    <li
                      key={item.id}
                      style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}
                    >
                      <span>
                        {item.product_title_snapshot} × {item.quantity}
                      </span>
                      <strong>
                        {formatPrice(Number(item.unit_price_at_purchase) * item.quantity)}
                      </strong>
                    </li>
                  ))}
                </ul>

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginTop: 14,
                    paddingTop: 12,
                    borderTop: '1px solid var(--color-border)',
                  }}
                >
                  <strong>Total: {formatPrice(order.total_amount)}</strong>

                  {order.status === 'pending' ? (
                    <button
                      type="button"
                      className="btn btn-sm btn-danger-outline"
                      disabled={cancellingId === order.id}
                      onClick={() => setPendingCancelId(order.id)}
                    >
                      {cancellingId === order.id ? 'Cancelling...' : 'Cancel Pending Order'}
                    </button>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(pendingCancelId)}
        title="Cancel pending order?"
        message="Are you sure you want to cancel this pending order? Reserved stock will be released."
        confirmLabel="Cancel Order"
        busy={Boolean(pendingCancelId && cancellingId === pendingCancelId)}
        onConfirm={handleConfirmCancel}
        onCancel={() => setPendingCancelId(null)}
      />
    </>
  );
}
