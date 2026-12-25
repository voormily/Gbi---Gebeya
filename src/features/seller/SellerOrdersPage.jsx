/**
 * Seller Incoming Orders Page (`/seller/orders`)
 *
 * Groups incoming `order_items` by order ID and lets approved sellers advance order status
 * along the state machine (`pending` -> `confirmed` -> `ready` -> `completed`, or `cancelled` from `pending`).
 *
 * Important rules:
 * - Shared multi-seller orders (`sellerCounts[orderId] > 1`) are locked from seller edits; only admins can update them.
 * - Cancelling an order requires a short reason (preset chips or custom text) saved via `update_order_status`.
 */
import { useContext, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import EmptyState from '../../components/common/EmptyState.jsx';
import ErrorBanner from '../../components/common/ErrorBanner.jsx';
import LoadingState from '../../components/common/LoadingState.jsx';
import {
  getSellerOrderSellerCounts,
  listSellerOrderItems,
  updateOrderStatus,
} from '../../services/orderService.js';
import { ADMIN_BADGE_EVENT, countUnseenItems, markItemsSeen } from '../../utils/adminBadges.js';
import {
  formatFulfillmentLabel,
  formatOrderStatusLabel,
  formatPrice,
  getAllowedNextOrderStatuses,
  ORDER_STATUS,
} from '../../utils/roles.js';
import { ROUTES } from '../../utils/routes.js';
import { AuthContext } from '../auth/authContext.js';

const SELLER_CANCEL_REASON_PRESETS = [
  'Buyer out of reach',
  'Out of stock',
  'Cannot be fulfilled',
  'Item damaged or unavailable',
  'Schedule conflict',
];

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
  const auth = useContext(AuthContext);
  const sellerId = auth?.profile?.id;
  const [items, setItems] = useState([]);
  const [sellerCounts, setSellerCounts] = useState({});
  const [activeTab, setActiveTab] = useState('pending');
  const [badgeTick, setBadgeTick] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busyOrderId, setBusyOrderId] = useState(null);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [reloadTick, setReloadTick] = useState(0);
  const [pendingCancelOrder, setPendingCancelOrder] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelReasonError, setCancelReasonError] = useState('');

  useEffect(() => {
    const handleBadgeUpdate = () => setBadgeTick((t) => t + 1);
    window.addEventListener(ADMIN_BADGE_EVENT, handleBadgeUpdate);
    return () => window.removeEventListener(ADMIN_BADGE_EVENT, handleBadgeUpdate);
  }, []);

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
        const list = itemsRes.data ?? [];
        setItems(list);
        const pendingOrderIds = [
          ...new Set(
            list
              .filter((item) => item.order_status === ORDER_STATUS.PENDING)
              .map((item) => item.order_id)
              .filter(Boolean)
          ),
        ];
        markItemsSeen(sellerId, 'seller_orders', pendingOrderIds);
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
  }, [reloadTick, sellerId]);

  const groupedOrders = useMemo(() => {
    const byId = new Map();
    for (const item of items) {
      if (!byId.has(item.order_id)) {
        byId.set(item.order_id, {
          order_id: item.order_id,
          order_status: item.order_status,
          cancelled_by_role: item.cancelled_by_role ?? null,
          cancellation_reason: item.cancellation_reason ?? null,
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

  const pendingOrders = useMemo(
    () =>
      groupedOrders.filter(
        (order) =>
          order.order_status !== ORDER_STATUS.COMPLETED &&
          order.order_status !== ORDER_STATUS.CANCELLED
      ),
    [groupedOrders]
  );
  const completedOrders = useMemo(
    () => groupedOrders.filter((order) => order.order_status === ORDER_STATUS.COMPLETED),
    [groupedOrders]
  );
  const cancelledOrders = useMemo(
    () => groupedOrders.filter((order) => order.order_status === ORDER_STATUS.CANCELLED),
    [groupedOrders]
  );

  const completedOrderIds = useMemo(
    () => completedOrders.map((order) => order.order_id),
    [completedOrders]
  );
  const cancelledOrderIds = useMemo(
    () => cancelledOrders.map((order) => order.order_id),
    [cancelledOrders]
  );

  useEffect(() => {
    if (activeTab === 'completed' && completedOrderIds.length > 0) {
      markItemsSeen(sellerId, 'seller_orders_completed', completedOrderIds);
    } else if (activeTab === 'cancelled' && cancelledOrderIds.length > 0) {
      markItemsSeen(sellerId, 'seller_orders_cancelled', cancelledOrderIds);
    }
  }, [activeTab, completedOrderIds, cancelledOrderIds, sellerId]);

  void badgeTick;
  const unseenCompletedCount = countUnseenItems(
    sellerId,
    'seller_orders_completed',
    completedOrderIds
  );
  const unseenCancelledCount = countUnseenItems(
    sellerId,
    'seller_orders_cancelled',
    cancelledOrderIds
  );

  const visibleOrders =
    activeTab === 'completed'
      ? completedOrders
      : activeTab === 'cancelled'
        ? cancelledOrders
        : pendingOrders;

  const orderTabs = [
    { value: 'pending', label: 'Pending', count: pendingOrders.length },
    { value: 'completed', label: 'Completed', count: unseenCompletedCount },
    { value: 'cancelled', label: 'Cancelled', count: unseenCancelledCount },
  ];

  async function handleTransition(order, nextStatus, cancellationReason = '') {
    setBusyOrderId(order.order_id);
    setError('');
    setStatusMessage('');

    const { error: updateErr } = cancellationReason
      ? await updateOrderStatus(order.order_id, nextStatus, order.order_status, cancellationReason)
      : await updateOrderStatus(order.order_id, nextStatus, order.order_status);
    setBusyOrderId(null);
    setPendingCancelOrder(null);
    setCancelReason('');
    setCancelReasonError('');

    if (updateErr) {
      setError(updateErr.message);
      return;
    }

    setStatusMessage(
      `Order #${String(order.order_id).slice(0, 8)} updated to "${formatOrderStatusLabel(nextStatus, order.fulfillment_method)}".`
    );
    setReloadTick((t) => t + 1);
  }

  function handleConfirmCancelOrder(event) {
    event.preventDefault();
    if (!pendingCancelOrder) return;
    const cleanReason = cancelReason.trim();
    if (cleanReason.length < 3) {
      setCancelReasonError('Please select or enter a cancellation reason (at least 3 characters).');
      return;
    }
    setCancelReasonError('');
    handleTransition(pendingCancelOrder, ORDER_STATUS.CANCELLED, cleanReason);
  }

  function closeCancelModal() {
    if (pendingCancelOrder && busyOrderId === pendingCancelOrder.order_id) return;
    setPendingCancelOrder(null);
    setCancelReason('');
    setCancelReasonError('');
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
        <div
          className="filter-pills"
          role="tablist"
          aria-label="Filter seller orders"
          style={{ marginBottom: 16 }}
        >
          {orderTabs.map((tab) => (
            <button
              key={tab.value}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.value}
              className={`filter-pill ${activeTab === tab.value ? 'active' : ''} ${tab.count > 0 ? 'btn--badged' : ''}`}
              onClick={() => setActiveTab(tab.value)}
            >
              {tab.label}
              {tab.count > 0 ? (
                <span className="btn-count-badge" aria-label={`${tab.count} orders`}>
                  {tab.count}
                </span>
              ) : null}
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
          <LoadingState message="Loading incoming orders..." />
        ) : visibleOrders.length === 0 ? (
          <EmptyState
            icon={
              activeTab === 'completed'
                ? 'task_alt'
                : activeTab === 'cancelled'
                  ? 'cancel'
                  : 'inbox'
            }
            title={
              activeTab === 'completed'
                ? 'No completed orders yet'
                : activeTab === 'cancelled'
                  ? 'No cancelled orders'
                  : 'No pending orders'
            }
            description={
              activeTab === 'completed'
                ? 'Completed orders appear here after handoff.'
                : activeTab === 'cancelled'
                  ? 'Orders cancelled by you, the buyer, or an admin appear here.'
                  : 'Active orders awaiting confirmation, pickup, or delivery appear here.'
            }
            actionLabel={activeTab === 'pending' ? 'Manage My Listings' : undefined}
            actionTo={activeTab === 'pending' ? ROUTES.SELLER_PRODUCTS : undefined}
          />
        ) : (
          <div className="order-list">
            {visibleOrders.map((order) => {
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
                  {order.order_status === ORDER_STATUS.CANCELLED && order.cancellation_reason ? (
                    <p className="cancel-reason-note">
                      <strong>Cancellation reason:</strong> {order.cancellation_reason}
                    </p>
                  ) : null}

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
                              onClick={() => {
                                setCancelReason('');
                                setCancelReasonError('');
                                setPendingCancelOrder(order);
                              }}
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

      {pendingCancelOrder ? (
        <div
          className="confirm-backdrop"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              closeCancelModal();
            }
          }}
        >
          <form
            className="confirm-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="seller-cancel-dialog-title"
            onSubmit={handleConfirmCancelOrder}
          >
            <div className="confirm-dialog__header">
              <span className="confirm-dialog__icon" aria-hidden="true">
                <span className="material-symbols-rounded">warning</span>
              </span>
              <div>
                <h2 id="seller-cancel-dialog-title" className="confirm-dialog__title">
                  Cancel pending order?
                </h2>
                <p className="confirm-dialog__message">
                  Cancel order #{String(pendingCancelOrder.order_id).slice(0, 8)} (
                  {formatPrice(pendingCancelOrder.subtotal)})? Reserved product stock will be
                  restored atomically. Please tell the buyer why.
                </p>
              </div>
            </div>

            <div className="form-stack" style={{ marginTop: 14 }}>
              <div
                style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}
                aria-label="Quick cancellation reasons"
              >
                {SELLER_CANCEL_REASON_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={`filter-pill filter-pill--sub ${cancelReason === preset ? 'active' : ''}`}
                    onClick={() => {
                      setCancelReason(preset);
                      setCancelReasonError('');
                    }}
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <div className="form-field">
                <label htmlFor="seller-cancel-reason">Cancellation Reason</label>
                <textarea
                  id="seller-cancel-reason"
                  rows={2}
                  required
                  minLength={3}
                  maxLength={300}
                  value={cancelReason}
                  onChange={(e) => {
                    setCancelReason(e.target.value);
                    if (cancelReasonError) setCancelReasonError('');
                  }}
                  placeholder="e.g. Out of reach, item out of stock, cannot be fulfilled..."
                />
                {cancelReasonError ? (
                  <p className="field-error" role="alert">
                    {cancelReasonError}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="confirm-dialog__actions">
              <button
                type="button"
                className="btn btn-sm btn-outline"
                disabled={busyOrderId === pendingCancelOrder.order_id}
                onClick={closeCancelModal}
              >
                Keep Order
              </button>
              <button
                type="submit"
                className="btn btn-sm btn-danger"
                disabled={busyOrderId === pendingCancelOrder.order_id}
              >
                {busyOrderId === pendingCancelOrder.order_id ? 'Cancelling...' : 'Cancel Order'}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </>
  );
}
