/**
 * Seller Studio Dashboard (`/seller/dashboard`)
 *
 * Entry hub for approved campus sellers showing store name, summary stats (active listings,
 * total stock, incoming order items), and quick navigation to create listings, manage inventory,
 * fulfill orders, or edit the store profile.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ErrorBanner from '../../components/common/ErrorBanner.jsx';
import LoadingState from '../../components/common/LoadingState.jsx';
import { listSellerOrderItems } from '../../services/orderService.js';
import { listSellerProducts } from '../../services/productService.js';
import { getMySellerApplication } from '../../services/sellerService.js';
import { ROUTES } from '../../utils/routes.js';

export default function SellerDashboardPage() {
  const [store, setStore] = useState(null);
  const [products, setProducts] = useState([]);
  const [orderItems, setOrderItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    async function loadDashboard() {
      setLoading(true);
      const [storeRes, prodRes, orderRes] = await Promise.all([
        getMySellerApplication(),
        listSellerProducts(),
        listSellerOrderItems(),
      ]);

      if (!active) return;

      const firstError = storeRes.error || prodRes.error || orderRes.error;
      if (firstError) {
        setError(firstError.message);
      }

      setStore(storeRes.data ?? null);
      setProducts(prodRes.data ?? []);
      setOrderItems(orderRes.data ?? []);
      setLoading(false);
    }

    loadDashboard();
    return () => {
      active = false;
    };
  }, []);

  const activeListings = products.filter((p) => p.status === 'active').length;
  const totalStock = products.reduce((sum, p) => sum + Number(p.stock_quantity ?? 0), 0);

  return (
    <>
      <section className="page-header">
        <div className="container">
          <h1>Seller Studio{store?.store_name ? `  ${store.store_name}` : ''}</h1>
          <p>Manage your published listings, stock quantities, and incoming campus orders.</p>
        </div>
      </section>

      <section className="page-section container">
        <div className="dashboard-nav">
          <Link to={ROUTES.SELLER_PRODUCT_NEW} className="btn btn-primary btn-sm">
            + Add New Product
          </Link>
          <Link to={ROUTES.SELLER_PRODUCTS} className="btn btn-outline btn-sm">
            Manage Listings
          </Link>
          <Link to={ROUTES.SELLER_ORDERS} className="btn btn-outline btn-sm">
            Incoming Orders
          </Link>
          <Link to={ROUTES.SELL} className="btn btn-outline btn-sm">
            Edit Store Profile
          </Link>
        </div>

        <ErrorBanner message={error} onDismiss={() => setError('')} />

        {loading ? (
          <LoadingState message="Loading seller studio..." />
        ) : (
          <>
            <div className="dashboard-stats">
              <div className="stat-card">
                <p className="stat-card__label">Active Listings</p>
                <p className="stat-card__value">{activeListings}</p>
              </div>
              <div className="stat-card">
                <p className="stat-card__label">Total Units in Stock</p>
                <p className="stat-card__value">{totalStock}</p>
              </div>
              <div className="stat-card">
                <p className="stat-card__label">Incoming Order Items</p>
                <p className="stat-card__value">{orderItems.length}</p>
              </div>
            </div>

            <div className="panel">
              <h2>Store Pickup &amp; Fulfillment Summary</h2>
              <p className="text-muted">
                Default pickup spot:{' '}
                <strong>{store?.campus_pickup_location || 'Not set'}</strong> · Seller delivery:{' '}
                <strong>{store?.delivery_available ? 'Enabled' : 'Disabled'}</strong>
              </p>
            </div>
          </>
        )}
      </section>
    </>
  );
}
