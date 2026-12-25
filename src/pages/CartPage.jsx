/**
 * Shopping Cart Page (`/cart`)
 *
 * Loads the buyer's persisted cart from `cartService`, displays thumbnails, line subtotals,
 * quantity controls, item removal, and clear-cart actions guarded by `<ConfirmDialog />`.
 * Dispatches `gbi-cart-updated` after changes so `Navbar` stays in sync, and links to `/checkout`.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ConfirmDialog from '../components/common/ConfirmDialog.jsx';
import EmptyState from '../components/common/EmptyState.jsx';
import ErrorBanner from '../components/common/ErrorBanner.jsx';
import LoadingState from '../components/common/LoadingState.jsx';
import {
  clearCart,
  getCart,
  removeFromCart,
  updateCartItemQuantity,
} from '../services/cartService.js';
import { NEUTRAL_PRODUCT_PLACEHOLDER } from '../utils/categoryImages.js';
import { formatPrice } from '../utils/roles.js';
import { ROUTES, productDetailPath } from '../utils/routes.js';

export default function CartPage() {
  const [cart, setCart] = useState({ items: [], itemCount: 0, totalAmount: 0 });
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [reloadTick, setReloadTick] = useState(0);
  const [pendingAction, setPendingAction] = useState(null);

  useEffect(() => {
    let active = true;

    async function fetchCart() {
      const { data, error: fetchError } = await getCart();
      if (!active) return;
      if (fetchError) {
        setError(fetchError.message);
      } else if (data) {
        setCart(data);
      }
      setLoading(false);
    }

    fetchCart();
    return () => {
      active = false;
    };
  }, [reloadTick]);

  async function handleQuantityChange(productId, nextQty) {
    setBusyId(productId);
    setError('');
    const { error: updateError } = await updateCartItemQuantity(productId, nextQty);
    setBusyId(null);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    window.dispatchEvent(new Event('gbi-cart-updated'));
    setReloadTick((t) => t + 1);
  }

  async function handleRemove(productId) {
    setBusyId(productId);
    setError('');
    const { error: removeError } = await removeFromCart(productId);
    setBusyId(null);

    if (removeError) {
      setError(removeError.message);
      return;
    }

    window.dispatchEvent(new Event('gbi-cart-updated'));
    setReloadTick((t) => t + 1);
  }

  async function handleClear() {
    setBusyId('all');
    setError('');
    const { error: clearError } = await clearCart();
    setBusyId(null);

    if (clearError) {
      setError(clearError.message);
      return;
    }

    window.dispatchEvent(new Event('gbi-cart-updated'));
    setReloadTick((t) => t + 1);
  }

  async function handleConfirmAction() {
    if (!pendingAction) return;
    if (pendingAction.type === 'remove') {
      await handleRemove(pendingAction.productId);
    } else if (pendingAction.type === 'clear') {
      await handleClear();
    }
    setPendingAction(null);
  }

  return (
    <>
      <section className="page-header">
        <div className="container">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link to={ROUTES.HOME}>Home</Link>
            <span aria-hidden="true">/</span>
            <span>Shopping Cart</span>
          </nav>
          <h1>Your Shopping Cart</h1>
          <p>Review items and quantities before proceeding to campus checkout.</p>
        </div>
      </section>

      <section className="page-section container">
        <ErrorBanner message={error} onDismiss={() => setError('')} />

        {loading ? (
          <LoadingState message="Loading your shopping cart..." />
        ) : cart.items.length === 0 ? (
          <EmptyState
            icon="shopping_cart"
            title="Your cart is empty"
            description="Discover textbooks, electronics, and dorm essentials in the campus marketplace."
            actionLabel="Browse Marketplace"
            actionTo={ROUTES.PRODUCTS}
          />
        ) : (
          <div className="two-col-layout">
            <div className="cart-list">
              {cart.items.map((item) => {
                const product = item.product || {};
                const stock = Number(product.stock_quantity ?? 0);
                const disabled = busyId === item.product_id || busyId === 'all';

                return (
                  <article key={item.id} className="cart-item">
                    <img
                      src={product.image_url || NEUTRAL_PRODUCT_PLACEHOLDER}
                      alt={product.title || 'Product'}
                      className="cart-item-img"
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = NEUTRAL_PRODUCT_PLACEHOLDER;
                      }}
                    />

                    <div className="cart-item-details">
                      <h3>
                        <Link to={productDetailPath(item.product_id)}>
                          {product.title || 'Unavailable product'}
                        </Link>
                      </h3>
                      <p className="cart-item-meta">
                        Unit price: {formatPrice(product.price)} · {stock} available
                      </p>
                      <p className="cart-item-price">
                        Subtotal: {formatPrice(item.line_subtotal)}
                      </p>
                    </div>

                    <div className="cart-item-actions">
                      <div className="qty-stepper" aria-label={`Quantity for ${product.title}`}>
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => handleQuantityChange(item.product_id, item.quantity - 1)}
                          aria-label="Decrease quantity"
                        >
                          −
                        </button>
                        <span>{item.quantity}</span>
                        <button
                          type="button"
                          disabled={disabled || item.quantity >= stock}
                          onClick={() => handleQuantityChange(item.product_id, item.quantity + 1)}
                          aria-label="Increase quantity"
                        >
                          +
                        </button>
                      </div>

                      <button
                        type="button"
                        className="btn btn-sm btn-danger-outline"
                        disabled={disabled}
                        onClick={() =>
                          setPendingAction({
                            type: 'remove',
                            productId: item.product_id,
                            title: product.title || 'this item',
                          })
                        }
                      >
                        Remove
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            <aside className="summary-card">
              <h2>Order Summary</h2>
              <div className="summary-rows">
                <div className="summary-row">
                  <span>Items</span>
                  <strong>{cart.itemCount}</strong>
                </div>
                <div className="summary-row total">
                  <span>Total</span>
                  <span>{formatPrice(cart.totalAmount)}</span>
                </div>
              </div>

              <div className="summary-actions">
                <Link to={ROUTES.CHECKOUT} className="btn btn-primary">
                  Proceed to Checkout
                </Link>
                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={busyId === 'all'}
                  onClick={() => setPendingAction({ type: 'clear' })}
                >
                  Clear Cart
                </button>
              </div>
            </aside>
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={pendingAction?.type === 'clear' ? 'Clear shopping cart?' : 'Remove item from cart?'}
        message={
          pendingAction?.type === 'clear'
            ? 'Are you sure you want to remove all items from your shopping cart?'
            : pendingAction
              ? `Are you sure you want to remove "${pendingAction.title}" from your cart?`
              : ''
        }
        confirmLabel={pendingAction?.type === 'clear' ? 'Clear Cart' : 'Remove Item'}
        busy={Boolean(busyId)}
        onConfirm={handleConfirmAction}
        onCancel={() => setPendingAction(null)}
      />
    </>
  );
}
