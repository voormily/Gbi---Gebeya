import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import EmptyState from '../../components/common/EmptyState.jsx';
import ErrorBanner from '../../components/common/ErrorBanner.jsx';
import LoadingState from '../../components/common/LoadingState.jsx';
import { listSellerOrderItems } from '../../services/orderService.js';
import { formatFulfillmentLabel, formatPrice } from '../../utils/roles.js';
import { ROUTES } from '../../utils/routes.js';

export default function SellerOrdersPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    async function loadOrders() {
      setLoading(true);
      const { data, error: fetchError } = await listSellerOrderItems();
      if (!active) return;

      if (fetchError) {
        setError(fetchError.message);
      } else {
        setItems(data ?? []);
      }
      setLoading(false);
    }

    loadOrders();
    return () => {
      active = false;
    };
  }, []);

  return (
    <>
      <section className="page-header">
        <div className="container">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link to={ROUTES.SELLER_DASHBOARD}>Seller Studio</Link>
            <span aria-hidden="true">/</span>
            <span>Incoming Orders</span>
          </nav>
          <h1>Incoming Orders (MVP View)</h1>
          <p>Order items placed by campus buyers for your listings.</p>
        </div>
      </section>

      <section className="page-section container">
        <ErrorBanner message={error} onDismiss={() => setError('')} />

        {loading ? (
          <LoadingState message="Loading incoming order items..." />
        ) : items.length === 0 ? (
          <EmptyState
            icon="inbox"
            title="No incoming orders yet"
            description="When buyers checkout products from your store, their order items appear here."
            actionLabel="Manage My Listings"
            actionTo={ROUTES.SELLER_PRODUCTS}
          />
        ) : (
          <div className="order-list">
            {items.map((item) => (
              <article key={item.order_item_id} className="order-card">
                <div className="order-card-head">
                  <div>
                    <strong>{item.product_title_snapshot}</strong> × {item.quantity}{' '}
                    <span className="text-muted">
                      (Order #{String(item.order_id).slice(0, 8)})
                    </span>
                  </div>
                  <span className={`status-pill status-pill--${item.order_status}`}>
                    {item.order_status}
                  </span>
                </div>

                <p>
                  Line Total:{' '}
                  <strong>
                    {formatPrice(Number(item.unit_price_at_purchase) * Number(item.quantity))}
                  </strong>{' '}
                  · Buyer: <strong>{item.buyer_name || 'Student Buyer'}</strong> · Phone:{' '}
                  <strong>{item.contact_phone}</strong>
                </p>
                <p>
                  Fulfillment: <strong>{formatFulfillmentLabel(item.fulfillment_method)}</strong> ·
                  Meetup: <strong>{item.meetup_location}</strong> · Placed:{' '}
                  {new Date(item.ordered_at).toLocaleString()}
                </p>
                {item.note ? <p>Buyer Note: {item.note}</p> : null}
              </article>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
