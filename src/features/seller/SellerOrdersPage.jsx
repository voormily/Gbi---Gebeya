import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import EmptyState from '../../components/common/EmptyState.jsx';
import ErrorBanner from '../../components/common/ErrorBanner.jsx';
import LoadingState from '../../components/common/LoadingState.jsx';
import {
  getSellerOrderSellerCounts,
  listSellerOrderItems,
  updateOrderStatus,
} from '../../services/orderService.js';
import {
  formatFulfillmentLabel,
  formatOrderStatusLabel,
  formatPrice,
  getAllowedNextOrderStatuses,
  ORDER_STATUS,
} from '../../utils/roles.js';
import { ROUTES } from '../../utils/routes.js';

function getActionLabel(nextStatus, fulfillmentMethod) {
  if (nextStatus === ORDER_STATUS.CONFIRMED) return 'Confirm Order';
  if (nextStatus === ORDER_STATUS.READY) {
    return fulfillmentMethod === 'seller_delivery'
      ? 'Mark Out for Delivery'
      : 'Mark Ready for Pickup';
  }
  if (nextStatus === ORDER_STATUS.COMPLETED) return 'Mark Completed';
  if (nextStatus === ORDER_STATUS.CANCELLED) return 'Cancel Order';
  return formatOrderStatusLabel(nextStatus, fulfillmentMethod);
}

export default function SellerOrdersPage() {
  const [items, setItems] = useState([]);
  const [sellerCounts, setSellerCounts] = useState({});
  const [loading, setLoading] = useState(true);
  const [busyOrderId, setBusyOrderId] = useState(null);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [reloadTick, setReloadTick] = useState(0);
  const [pendingCancelOrder, setPendingCancelOrder] = useState(null);

  useEffect(() => {
    let active = true;

    async function loadOrders() {
      setLoading(true);
      const [itemsRes, countsRes] = await Promise.all([
        listSellerOrderItems(),
        getSellerOrderSellerCounts(),
      ]);
      if (!active) return;

      if (itemsRes.error) {
        setError(itemsRes.error.message);
      } else {
        setItems(itemsRes.data ?? []);
      }
      if (!countsRes.error && countsRes.data) {
        setSellerCounts(countsRes.data);
      }
      setLoading(false);
    }

    loadOrders();
    return () => {
      active = false;
    };
  }, [reloadTick]);

  const groupedOrders = useMemo(() => {
    const byId = new Map();
    for (const item of items) {
      if (!byId.has(item.order_id)) {
        byId.set(item.order_id, {
          order_id: item.order_id,
          order_status: item.order_status,
          cancelled_by_role: item.cancelled_by_role ?? null,
          fulfillment_method: item.fulfillment_method,
          meetup_location: item.meetup_location,
          contact_phone: item.contact_phone,
          note: item.note,
          buyer_name: item.buyer_name,
          ordered_at: item.ordered_at,
          seller_count: sellerCounts[item.order_id] ?? 1,
          subtotal: 0,
          items: [],
        });
      }
      const group = byId.get(item.order_id);
      group.items.push(item);
      group.subtotal += Number(item.unit_price_at_purchase) * Number(item.quantity);
    }
    return [...byId.values()];
  }, [items, sellerCounts]);

  async function handleTransition(order, nextStatus) {
    setBusyOrderId(order.order_id);
    setError('');
    setStatusMessage('');

    const { error: updateErr } = await updateOrderStatus(
      order.order_id,
      nextStatus,
      order.order_status
    );
    setBusyOrderId(null);
    setPendingCancelOrder(null);

    if (updateErr) {
      setError(updateErr.message);
      return;
    }

    setStatusMessage(
      `Order #${String(order.order_id).slice(0, 8)} updated to "${formatOrderStatusLabel(nextStatus, order.fulfillment_method)}".`
    );
    setReloadTick((t) => t + 1);
  }

  return (
    <>
      <section className="page-header">
        <div className="container">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link to={ROUTES.SELLER_DASHBOARD}>Seller Studio</Link>
            <span aria-hidden="true">/</span>
            <span>Incoming Orders</span>
          </nav>
          <h1>Incoming Orders</h1>
          <p>Confirm orders, mark items ready for pickup or delivery, and complete handoffs.</p>
        </div>
      </section>

      <section className="page-section container">
        <ErrorBanner message={error} onDismiss={() => setError('')} />
        {statusMessage ? (
          <div className="form-status success" role="status">
            {statusMessage}
          </div>
        ) : null}

        {loading ? (
          <LoadingState message="Loading incoming orders..." />
        ) : groupedOrders.length === 0 ? (
          <EmptyState
            icon="inbox"
            title="No incoming orders yet"
            description="When buyers checkout products from your store, their orders appear here."
            actionLabel="Manage My Listings"
            actionTo={ROUTES.SELLER_PRODUCTS}
          />
        ) : (
          <div className="order-list">
            {groupedOrders.map((order) => {
              const isSharedOrder = order.seller_count > 1;
              const nextStatuses = getAllowedNextOrderStatuses(order.order_status);
              const isBusy = busyOrderId === order.order_id;

              return (
                <article key={order.order_id} className="order-card">
                  <div className="order-card-head">
                    <div>
                      <strong>Order #{String(order.order_id).slice(0, 8)}</strong>{' '}
                      <span className="text-muted">
                        · {new Date(order.ordered_at).toLocaleString()}
                      </span>
                    </div>
                    <span className={`status-pill status-pill--${order.order_status}`}>
                      {formatOrderStatusLabel(
                        order.order_status,
                        order.fulfillment_method,
                        order.cancelled_by_role
                      )}
                    </span>
                  </div>

                  <p>
                    Buyer: <strong>{order.buyer_name || 'Student Buyer'}</strong> · Phone:{' '}
                    <strong>{order.contact_phone}</strong>
                  </p>
                  <p>
                    Fulfillment: <strong>{formatFulfillmentLabel(order.fulfillment_method)}</strong>{' '}
                    · Meetup: <strong>{order.meetup_location}</strong>
                  </p>
                  {order.note ? <p>Buyer Note: {order.note}</p> : null}

                  <ul style={{ marginTop: 10, display: 'grid', gap: 6 }}>
                    {order.items.map((item) => (
                      <li
                        key={item.order_item_id}
                        style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}
                      >
                        <span>
                          {item.product_title_snapshot} × {item.quantity}
                        </span>
                        <strong>
                          {formatPrice(Number(item.unit_price_at_purchase) * Number(item.quantity))}
                        </strong>
                      </li>
                    ))}
                  </ul>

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
                    <strong>Your Subtotal: {formatPrice(order.subtotal)}</strong>

                    {isSharedOrder ? (
                      <span className="text-muted" style={{ fontSize: 13 }}>
                        Shared order ({order.seller_count} sellers) — managed by administrator.
                      </span>
                    ) : nextStatuses.length > 0 ? (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                        {nextStatuses.map((nextStatus) =>
                          nextStatus === ORDER_STATUS.CANCELLED ? (
                            <button
                              key={nextStatus}
                              type="button"
                              className="btn btn-sm btn-danger-outline"
                              disabled={isBusy}
                              onClick={() => setPendingCancelOrder(order)}
                            >
                              {isBusy ? 'Updating...' : 'Cancel Order'}
                            </button>
                          ) : (
                            <button
                              key={nextStatus}
                              type="button"
                              className="btn btn-sm btn-primary"
                              disabled={isBusy}
                              onClick={() => handleTransition(order, nextStatus)}
                            >
                              {isBusy
                                ? 'Updating...'
                                : getActionLabel(nextStatus, order.fulfillment_method)}
                            </button>
                          )
                        )}
                      </div>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(pendingCancelOrder)}
        title="Cancel pending order?"
        message={
          pendingCancelOrder
            ? `Cancel order #${String(pendingCancelOrder.order_id).slice(0, 8)} (${formatPrice(pendingCancelOrder.subtotal)})? Reserved product stock will be restored atomically.`
            : ''
        }
        confirmLabel="Cancel Order"
        busy={Boolean(pendingCancelOrder && busyOrderId === pendingCancelOrder.order_id)}
        onConfirm={() =>
          pendingCancelOrder && handleTransition(pendingCancelOrder, ORDER_STATUS.CANCELLED)
        }
        onCancel={() => setPendingCancelOrder(null)}
      />
    </>
  );
}
