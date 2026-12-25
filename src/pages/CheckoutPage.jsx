/**
 * Checkout Page (`/checkout`)
 *
 * Validates that the cart is non-empty and determines which fulfillment methods (campus pickup /
 * seller-arranged delivery) all cart items support. Pre-fills phone and campus location from the
 * user profile, validates Ethiopian phone format, and submits via the atomic `place_order` RPC.
 */
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import EmptyState from '../components/common/EmptyState.jsx';
import ErrorBanner from '../components/common/ErrorBanner.jsx';
import LoadingState from '../components/common/LoadingState.jsx';
import { useAuth } from '../features/auth/useAuth.js';
import { getCart } from '../services/cartService.js';
import { createOrderFromCart } from '../services/orderService.js';
import { FULFILLMENT_METHODS, formatPrice } from '../utils/roles.js';
import { ROUTES } from '../utils/routes.js';
import { validateEthiopianPhone, validateRequiredText } from '../utils/validation.js';

export default function CheckoutPage() {
  const { profile } = useAuth();
  const navigate = useNavigate();

  const [cart, setCart] = useState({ items: [], itemCount: 0, totalAmount: 0 });
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmedOrderId, setConfirmedOrderId] = useState('');

  const [fulfillmentMethod, setFulfillmentMethod] = useState(FULFILLMENT_METHODS.CAMPUS_PICKUP);
  const [meetupLocation, setMeetupLocation] = useState(() => profile?.campus_location || '');
  const [contactPhone, setContactPhone] = useState(() => profile?.phone || '');
  const [note, setNote] = useState('');

  useEffect(() => {
    let active = true;

    async function loadCart() {
      setLoading(true);
      const { data, error: fetchError } = await getCart();
      if (!active) return;

      if (fetchError) {
        setError(fetchError.message);
      } else if (data) {
        setCart(data);
        const supportsPickup = data.items.every(
          (item) => item.product?.campus_pickup_available !== false
        );
        const supportsDelivery = data.items.every(
          (item) => item.product?.seller_delivery_available === true
        );
        if (!supportsPickup && supportsDelivery) {
          setFulfillmentMethod(FULFILLMENT_METHODS.SELLER_DELIVERY);
        }
      }
      setLoading(false);
    }

    loadCart();
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    const locationErr = validateRequiredText(meetupLocation, 'Campus meetup location', 2);
    if (locationErr) {
      setError(locationErr);
      return;
    }

    const phoneErr = validateEthiopianPhone(contactPhone, { required: true });
    if (phoneErr) {
      setError(phoneErr);
      return;
    }

    setSubmitting(true);

    const { data, error: orderError } = await createOrderFromCart({
      fulfillmentMethod,
      meetupLocation,
      contactPhone,
      note,
    });
    setSubmitting(false);

    if (orderError) {
      setError(orderError.message);
      return;
    }

    window.dispatchEvent(new Event('gbi-cart-updated'));
    setConfirmedOrderId(data?.orderId || 'created');
  }

  if (loading) {
    return (
      <section className="page-section container">
        <LoadingState message="Preparing checkout..." />
      </section>
    );
  }

  if (confirmedOrderId) {
    return (
      <section className="page-section container">
        <div className="empty-state">
          <span className="material-symbols-rounded" aria-hidden="true">
            check_circle
          </span>
          <h2>Order Confirmed</h2>
          <p>
            Your order has been recorded and stock has been reserved. Order reference:{' '}
            <strong>{confirmedOrderId}</strong>
          </p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => navigate(ROUTES.ORDERS)}
            >
              View Order History
            </button>
            <Link to={ROUTES.PRODUCTS} className="btn btn-outline">
              Continue Shopping
            </Link>
          </div>
        </div>
      </section>
    );
  }

  if (cart.items.length === 0) {
    return (
      <section className="page-section container">
        <EmptyState
          icon="shopping_bag"
          title="Cannot checkout an empty cart"
          description="Add at least one item to your cart before placing an order."
          actionLabel="Browse Marketplace"
          actionTo={ROUTES.PRODUCTS}
        />
      </section>
    );
  }

  const allSupportPickup = cart.items.every((i) => i.product?.campus_pickup_available !== false);
  const allSupportDelivery = cart.items.every((i) => i.product?.seller_delivery_available === true);

  return (
    <>
      <section className="page-header">
        <div className="container">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link to={ROUTES.CART}>Cart</Link>
            <span aria-hidden="true">/</span>
            <span>Checkout</span>
          </nav>
          <h1>Campus Checkout</h1>
          <p>
            Select a campus handoff option and confirm your order. No online payment gateway is
            requiredpayment is arranged during campus handoff.
          </p>
        </div>
      </section>

      <section className="page-section container">
        <ErrorBanner message={error} onDismiss={() => setError('')} />

        <div className="two-col-layout">
          <form className="panel form-stack" onSubmit={handleSubmit}>
            <h2>Fulfillment &amp; Contact Details</h2>

            <fieldset className="radio-group">
              <legend>Fulfillment Method</legend>

              <label className="radio-option">
                <input
                  type="radio"
                  name="fulfillmentMethod"
                  value={FULFILLMENT_METHODS.CAMPUS_PICKUP}
                  checked={fulfillmentMethod === FULFILLMENT_METHODS.CAMPUS_PICKUP}
                  disabled={!allSupportPickup}
                  onChange={(e) => setFulfillmentMethod(e.target.value)}
                />
                <span>
                  <strong>Campus Pickup</strong>  Meet seller at an agreed campus spot
                  {!allSupportPickup ? ' (not available for all cart items)' : ''}
                </span>
              </label>

              <label className="radio-option">
                <input
                  type="radio"
                  name="fulfillmentMethod"
                  value={FULFILLMENT_METHODS.SELLER_DELIVERY}
                  checked={fulfillmentMethod === FULFILLMENT_METHODS.SELLER_DELIVERY}
                  disabled={!allSupportDelivery}
                  onChange={(e) => setFulfillmentMethod(e.target.value)}
                />
                <span>
                  <strong>Seller-Arranged Delivery</strong>  Seller delivers on campus
                  {!allSupportDelivery ? ' (not offered for all cart items)' : ''}
                </span>
              </label>
            </fieldset>

            <div className="form-field">
              <label htmlFor="checkout-location">Campus Meetup / Delivery Location</label>
              <input
                id="checkout-location"
                type="text"
                required
                minLength={2}
                value={meetupLocation}
                onChange={(e) => setMeetupLocation(e.target.value)}
                placeholder="e.g. Main Library Entrance or Dormitory Block 4"
              />
            </div>

            <div className="form-field">
              <label htmlFor="checkout-phone">Contact Phone Number</label>
              <input
                id="checkout-phone"
                type="tel"
                required
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="0911223344 or +251911223344"
                aria-describedby="checkout-phone-hint"
              />
              <span id="checkout-phone-hint" className="text-muted" style={{ fontSize: 12 }}>
                10 digits starting with 09/07, or 12 digits starting with +251
              </span>
            </div>

            <div className="form-field">
              <label htmlFor="checkout-note">Order Note (optional)</label>
              <textarea
                id="checkout-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Preferred meetup time or instructions for the seller"
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Placing Order...' : `Place Order (${formatPrice(cart.totalAmount)})`}
            </button>
          </form>

          <aside className="summary-card">
            <h2>Items ({cart.itemCount})</h2>
            <div className="summary-rows">
              {cart.items.map((item) => (
                <div key={item.id} className="summary-row">
                  <span>
                    {item.product?.title} × {item.quantity}
                  </span>
                  <strong>{formatPrice(item.line_subtotal)}</strong>
                </div>
              ))}
              <div className="summary-row total">
                <span>Order Total</span>
                <span>{formatPrice(cart.totalAmount)}</span>
              </div>
            </div>
          </aside>
        </div>
      </section>
    </>
  );
}
