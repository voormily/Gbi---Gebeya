/**
 * Seller Listings Management Page (`/seller/products`)
 *
 * Displays all listings owned by the signed-in approved seller with inline stock quantity updates,
 * active/inactive status toggling, edit links, and delete confirmation (`<ConfirmDialog />`).
 * If a product has past orders, deletion is blocked server-side and sellers are advised to deactivate it instead.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import EmptyState from '../../components/common/EmptyState.jsx';
import ErrorBanner from '../../components/common/ErrorBanner.jsx';
import LoadingState from '../../components/common/LoadingState.jsx';
import {
  deleteProduct,
  listSellerProducts,
  updateInventory,
  updateProductStatus,
} from '../../services/productService.js';
import { NEUTRAL_PRODUCT_PLACEHOLDER } from '../../utils/categoryImages.js';
import { formatPrice } from '../../utils/roles.js';
import { ROUTES, sellerProductEditPath } from '../../utils/routes.js';

export default function SellerProductsPage() {
  const [products, setProducts] = useState([]);
  const [stockDrafts, setStockDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [reloadTick, setReloadTick] = useState(0);
  const [pendingDelete, setPendingDelete] = useState(null);

  useEffect(() => {
    let active = true;

    async function fetchProducts() {
      const { data, error: fetchError } = await listSellerProducts();
      if (!active) return;
      if (fetchError) {
        setError(fetchError.message);
      } else {
        const list = data ?? [];
        setProducts(list);
        const drafts = {};
        for (const p of list) {
          drafts[p.id] = String(p.stock_quantity ?? 0);
        }
        setStockDrafts(drafts);
      }
      setLoading(false);
    }

    fetchProducts();
    return () => {
      active = false;
    };
  }, [reloadTick]);

  async function handleStockSave(id) {
    setBusyId(id);
    setError('');
    setStatusMessage('');
    const { error: stockError } = await updateInventory(id, Number(stockDrafts[id]));
    setBusyId(null);

    if (stockError) {
      setError(stockError.message);
      return;
    }

    setStatusMessage('Inventory updated.');
    setReloadTick((t) => t + 1);
  }

  async function handleToggleStatus(product) {
    const nextStatus = product.status === 'active' ? 'inactive' : 'active';
    setBusyId(product.id);
    setError('');
    setStatusMessage('');
    const { error: statusErr } = await updateProductStatus(product.id, nextStatus);
    setBusyId(null);

    if (statusErr) {
      setError(statusErr.message);
      return;
    }

    setStatusMessage(`Product marked ${nextStatus}.`);
    setReloadTick((t) => t + 1);
  }

  async function handleConfirmDelete() {
    if (!pendingDelete) return;
    const product = pendingDelete;
    setBusyId(product.id);
    setError('');
    setStatusMessage('');
    const { error: delError } = await deleteProduct(product.id);
    setBusyId(null);
    setPendingDelete(null);

    if (delError) {
      setError(delError.message);
      return;
    }

    setStatusMessage(`Deleted "${product.title}".`);
    setReloadTick((t) => t + 1);
  }

  return (
    <>
      <section className="page-header">
        <div className="container">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link to={ROUTES.SELLER_DASHBOARD}>Seller Studio</Link>
            <span aria-hidden="true">/</span>
            <span>My Listings</span>
          </nav>
          <h1>My Product Listings</h1>
          <p>Update stock levels, toggle visibility, edit details, or remove unused listings.</p>
        </div>
      </section>

      <section className="page-section container">
        <div className="dashboard-nav">
          <Link to={ROUTES.SELLER_PRODUCT_NEW} className="btn btn-primary btn-sm">
            + Add Product Listing
          </Link>
          <Link to={ROUTES.SELLER_ORDERS} className="btn btn-outline btn-sm">
            View Incoming Orders
          </Link>
        </div>

        <ErrorBanner message={error} onDismiss={() => setError('')} />
        {statusMessage ? (
          <div className="form-status success" role="status">
            {statusMessage}
          </div>
        ) : null}

        {loading ? (
          <LoadingState message="Loading your listings..." />
        ) : products.length === 0 ? (
          <EmptyState
            icon="add_business"
            title="No listings created yet"
            description="Publish your first campus product to start receiving orders."
            actionLabel="Create Listing"
            actionTo={ROUTES.SELLER_PRODUCT_NEW}
          />
        ) : (
          <div className="manage-list">
            {products.map((product) => (
              <article key={product.id} className="manage-row">
                <div className="manage-row__main">
                  <img
                    src={product.image_url || NEUTRAL_PRODUCT_PLACEHOLDER}
                    alt={product.title}
                    className="manage-row__thumb"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = NEUTRAL_PRODUCT_PLACEHOLDER;
                    }}
                  />
                  <div>
                    <h2 style={{ fontSize: 16, marginBottom: 4 }}>{product.title}</h2>
                    <p className="text-muted" style={{ fontSize: 14 }}>
                      {formatPrice(product.price)} · {product.category?.name || 'Uncategorized'}{' '}
                      <span className={`status-pill status-pill--${product.status}`}>
                        {product.status}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="manage-row__actions">
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                    <span>Stock:</span>
                    <input
                      type="number"
                      min="0"
                      className="inline-input"
                      aria-label={`Stock quantity for ${product.title}`}
                      value={stockDrafts[product.id] ?? ''}
                      onChange={(e) =>
                        setStockDrafts((prev) => ({ ...prev, [product.id]: e.target.value }))
                      }
                    />
                  </label>

                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    disabled={busyId === product.id}
                    onClick={() => handleStockSave(product.id)}
                  >
                    Save Stock
                  </button>

                  <Link
                    to={sellerProductEditPath(product.id)}
                    className="btn btn-sm btn-outline"
                  >
                    Edit
                  </Link>

                  {product.status !== 'moderated' ? (
                    <button
                      type="button"
                      className="btn btn-sm btn-outline"
                      disabled={busyId === product.id}
                      onClick={() => handleToggleStatus(product)}
                    >
                      {product.status === 'active' ? 'Deactivate' : 'Activate'}
                    </button>
                  ) : null}

                  <button
                    type="button"
                    className="btn btn-sm btn-danger-outline"
                    disabled={busyId === product.id}
                    onClick={() => setPendingDelete(product)}
                  >
                    Delete
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete product listing?"
        message={
          pendingDelete
            ? `Are you sure you want to delete "${pendingDelete.title}"? This action cannot be undone.`
            : ''
        }
        confirmLabel="Delete Product"
        busy={Boolean(pendingDelete && busyId === pendingDelete.id)}
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </>
  );
}
