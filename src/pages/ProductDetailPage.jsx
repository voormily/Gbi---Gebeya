/**
 * Product Detail Page (`/products/:id`)
 *
 * Fetches a single listing with category and safe public seller info (store name, campus pickup
 * location, bio, and delivery availability), lets shoppers choose quantity and add to cart
 * (hidden for admins), and displays related products from the same category.
 */
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import EmptyState from '../components/common/EmptyState.jsx';
import ErrorBanner from '../components/common/ErrorBanner.jsx';
import LoadingState from '../components/common/LoadingState.jsx';
import ProductCard from '../components/common/ProductCard.jsx';
import { useAuth } from '../features/auth/useAuth.js';
import { addToCart } from '../services/cartService.js';
import { getProductById, listPublicProducts } from '../services/productService.js';
import { REPORT_REASONS, submitSellerReport } from '../services/reportService.js';
import { NEUTRAL_PRODUCT_PLACEHOLDER } from '../utils/categoryImages.js';
import { formatPrice } from '../utils/roles.js';
import { ROUTES } from '../utils/routes.js';

export default function ProductDetailPage() {
  const { id } = useParams();
  const { user, isAuthenticated, isAdmin } = useAuth();
  const navigate = useNavigate();

  const [product, setProduct] = useState(null);
  const [related, setRelated] = useState([]);
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReasons, setReportReasons] = useState([]);
  const [reportDetails, setReportDetails] = useState('');
  const [reportError, setReportError] = useState('');
  const [reportNotice, setReportNotice] = useState('');
  const [reporting, setReporting] = useState(false);

  useEffect(() => {
    if (!reportOpen) return undefined;
    function handleKeyDown(event) {
      if (event.key === 'Escape' && !reporting) {
        setReportOpen(false);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [reportOpen, reporting]);

  useEffect(() => {
    let active = true;

    async function loadDetail() {
      setLoading(true);
      setError('');
      setStatusMessage('');
      setQuantity(1);

      const { data, error: fetchError } = await getProductById(id);
      if (!active) return;

      if (fetchError || !data) {
        setError(fetchError?.message || 'Product not found.');
        setProduct(null);
        setLoading(false);
        return;
      }

      setProduct(data);

      if (data.category_id) {
        const { data: relData } = await listPublicProducts({
          categoryId: data.category_id,
          limit: 5,
        });
        if (active) {
          setRelated((relData ?? []).filter((item) => item.id !== data.id).slice(0, 4));
        }
      }

      setLoading(false);
    }

    loadDetail();
    return () => {
      active = false;
    };
  }, [id]);

  async function handleAddToCart() {
    if (!isAuthenticated) {
      navigate(ROUTES.LOGIN, { state: { from: `/products/${id}` } });
      return;
    }

    setAdding(true);
    setError('');
    setStatusMessage('');
    const { error: cartError } = await addToCart(product.id, quantity);
    setAdding(false);

    if (cartError) {
      setError(cartError.message);
      return;
    }

    window.dispatchEvent(new Event('gbi-cart-updated'));
    setStatusMessage(`Added ${quantity} unit(s) of "${product.title}" to your cart.`);
  }

  if (loading) {
    return (
      <section className="page-section container">
        <LoadingState message="Loading product details..." />
      </section>
    );
  }

  if (!product) {
    return (
      <section className="page-section container">
        <EmptyState
          icon="error_outline"
          title="Product not found"
          description={error || 'This listing may have been deactivated or removed.'}
          actionLabel="Back to Marketplace"
          actionTo={ROUTES.PRODUCTS}
        />
      </section>
    );
  }

  function openReportModal() {
    if (!isAuthenticated) {
      navigate(ROUTES.LOGIN);
      return;
    }
    setReportReasons([]);
    setReportDetails('');
    setReportError('');
    setReportOpen(true);
  }

  function toggleReportReason(preset) {
    setReportReasons((prev) =>
      prev.includes(preset) ? prev.filter((item) => item !== preset) : [...prev, preset]
    );
    setReportError('');
  }

  async function handleSubmitReport(event) {
    event.preventDefault();
    if (reportReasons.length === 0) {
      setReportError('Please select at least one reason for reporting this listing.');
      return;
    }
    setReporting(true);
    setReportError('');

    const { error: submitErr } = await submitSellerReport({
      productId: product.id,
      reasons: reportReasons,
      details: reportDetails,
    });
    setReporting(false);

    if (submitErr) {
      setReportError(submitErr.message);
      return;
    }

    setReportOpen(false);
    setReportReasons([]);
    setReportDetails('');
    setReportNotice('Report submitted. An administrator will review this listing.');
  }

  const maxStock = Number(product.stock_quantity ?? 0);
  const inStock = maxStock > 0;
  const canReport = !isAdmin && (!user?.id || user.id !== product.seller_id);

  return (
    <>
      <section className="page-header">
        <div className="container">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link to={ROUTES.HOME}>Home</Link>
            <span aria-hidden="true">/</span>
            <Link to={ROUTES.PRODUCTS}>Marketplace</Link>
            <span aria-hidden="true">/</span>
            <span>{product.title}</span>
          </nav>
        </div>
      </section>

      <section className="page-section container">
        <ErrorBanner message={error} onDismiss={() => setError('')} />

        {statusMessage ? (
          <div className="form-status success" role="status">
            {statusMessage}{' '}
            <Link to={ROUTES.CART} style={{ textDecoration: 'underline', fontWeight: 700 }}>
              View Cart
            </Link>
          </div>
        ) : null}

        <div className="product-detail-grid">
          <div className="product-gallery">
            <img
              src={product.image_url || NEUTRAL_PRODUCT_PLACEHOLDER}
              alt={product.title}
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src = NEUTRAL_PRODUCT_PLACEHOLDER;
              }}
            />
          </div>

          <div className="product-detail-panel">
            <div className="product-detail-meta">
              <span className="meta-pill">{product.category?.name || 'Campus Listing'}</span>
              <span className={`status-pill ${inStock ? 'status-pill--active' : 'status-pill--rejected'}`}>
                {inStock ? `In Stock (${maxStock})` : 'Out of Stock'}
              </span>
            </div>

            <h1 className="product-detail-title">{product.title}</h1>
            <p className="product-detail-price">{formatPrice(product.price)}</p>
            <p className="product-detail-desc">
              {product.description || 'No detailed description provided by the seller.'}
            </p>

            <ul className="product-highlights">
              <li>
                <span className="material-symbols-rounded" aria-hidden="true">
                  location_on
                </span>
                Campus Pickup:{' '}
                <strong>{product.campus_pickup_available ? 'Available' : 'Not offered'}</strong>
              </li>
              <li>
                <span className="material-symbols-rounded" aria-hidden="true">
                  local_shipping
                </span>
                Seller Delivery:{' '}
                <strong>{product.seller_delivery_available ? 'Available' : 'Not offered'}</strong>
              </li>
            </ul>

            {isAdmin ? (
              <div className="form-status" role="note" style={{ marginBottom: 16 }}>
                Viewing as Administrator  purchasing is disabled for admin accounts.
              </div>
            ) : (
              <div className="product-purchase-row">
                <div className="qty-stepper" aria-label="Select quantity">
                  <button
                    type="button"
                    disabled={!inStock || quantity <= 1}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                  >
                    −
                  </button>
                  <span>{quantity}</span>
                  <button
                    type="button"
                    disabled={!inStock || quantity >= maxStock}
                    onClick={() => setQuantity((q) => Math.min(maxStock, q + 1))}
                    aria-label="Increase quantity"
                  >
                    +
                  </button>
                </div>

                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!inStock || adding}
                  onClick={handleAddToCart}
                >
                  <span className="material-symbols-rounded" aria-hidden="true">
                    add_shopping_cart
                  </span>
                  {adding ? 'Adding...' : inStock ? 'Add to Cart' : 'Out of Stock'}
                </button>
              </div>
            )}

            <div className="seller-box">
              <div>
                Seller:{' '}
                <strong>
                  {product.seller?.store_name || product.seller?.full_name || 'Approved Campus Seller'}
                </strong>
              </div>
              {product.seller?.campus_location ? (
                <div>
                  Location: <strong>{product.seller.campus_location}</strong>
                </div>
              ) : null}
              {product.seller?.delivery_available !== undefined ? (
                <div>
                  Store Delivery:{' '}
                  <strong>
                    {product.seller.delivery_available ? 'Available' : 'Campus pickup only'}
                  </strong>
                </div>
              ) : null}
              {product.seller?.bio ? (
                <p className="seller-box__bio">{product.seller.bio}</p>
              ) : null}
              {canReport ? (
                <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--color-border)' }}>
                  <button
                    type="button"
                    className="account-card__ban-btn"
                    onClick={openReportModal}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                  >
                    <span className="material-symbols-rounded" aria-hidden="true" style={{ fontSize: 15 }}>
                      flag
                    </span>
                    Report Listing / Seller
                  </button>
                </div>
              ) : null}
            </div>
            {reportNotice ? (
              <div className="form-status success" role="status" style={{ marginTop: 12 }}>
                {reportNotice}
              </div>
            ) : null}
          </div>
        </div>

        {reportOpen ? (
          <div
            className="confirm-backdrop"
            role="presentation"
            onClick={(event) => {
              if (event.target === event.currentTarget && !reporting) {
                setReportOpen(false);
              }
            }}
          >
            <form
              className="confirm-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby="report-listing-title"
              onSubmit={handleSubmitReport}
            >
              <div className="confirm-dialog__header">
                <span className="confirm-dialog__icon" aria-hidden="true">
                  <span className="material-symbols-rounded">flag</span>
                </span>
                <div>
                  <h2 id="report-listing-title" className="confirm-dialog__title">
                    Report inappropriate listing
                  </h2>
                  <p className="confirm-dialog__message">
                    Report <strong>{product.title}</strong> so an administrator can review it and
                    take action if needed.
                  </p>
                </div>
              </div>

              <div className="form-stack" style={{ marginTop: 14 }}>
                <p className="text-muted" style={{ fontSize: 13 }}>
                  Select all reasons that apply.
                </p>
                <div
                  style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}
                  aria-label="Report reasons"
                >
                  {REPORT_REASONS.map((preset) => {
                    const selected = reportReasons.includes(preset);
                    return (
                      <button
                        key={preset}
                        type="button"
                        aria-pressed={selected}
                        className={`filter-pill filter-pill--sub ${selected ? 'active' : ''}`}
                        onClick={() => toggleReportReason(preset)}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>

                <div className="form-field">
                  <label htmlFor="report-listing-details">Additional details (optional)</label>
                  <textarea
                    id="report-listing-details"
                    rows={3}
                    maxLength={1000}
                    value={reportDetails}
                    onChange={(e) => setReportDetails(e.target.value)}
                    placeholder="Share anything that helps an admin assess this report..."
                  />
                </div>

                {reportError ? (
                  <p className="field-error" role="alert">
                    {reportError}
                  </p>
                ) : null}
              </div>

              <div className="confirm-dialog__actions">
                <button
                  type="button"
                  className="btn btn-sm btn-outline"
                  disabled={reporting}
                  onClick={() => setReportOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-sm btn-danger" disabled={reporting}>
                  {reporting ? 'Submitting...' : 'Submit Report'}
                </button>
              </div>
            </form>
          </div>
        ) : null}

        {related.length > 0 ? (
          <div className="related-section">
            <div className="section-heading">
              <div>
                <h2>Related Campus Listings</h2>
                <p>More items in {product.category?.name || 'this category'}.</p>
              </div>
            </div>
            <div className="product-grid">
              {related.map((item) => (
                <ProductCard key={item.id} product={item} />
              ))}
            </div>
          </div>
        ) : null}
      </section>
    </>
  );
}
