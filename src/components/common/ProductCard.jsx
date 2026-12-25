/**
 * Storefront Product Card (`ProductCard.jsx`)
 *
 * Displays a listing thumbnail (with neutral SVG fallback), stock badge, category, title link,
 * seller store name, ETB price, and an Add-to-Cart button.
 *
 * Behavior notes:
 * - Admins never see the Add-to-Cart button.
 * - Unauthenticated clicks redirect to `/login`.
 * - Dispatches the `gbi-cart-updated` window event after adding so `Navbar` refreshes its cart count.
 */
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../features/auth/useAuth.js';
import { addToCart } from '../../services/cartService.js';
import { NEUTRAL_PRODUCT_PLACEHOLDER } from '../../utils/categoryImages.js';
import { formatPrice } from '../../utils/roles.js';
import { ROUTES, productDetailPath } from '../../utils/routes.js';

export default function ProductCard({ product, onAdded }) {
  const { isAuthenticated, isAdmin } = useAuth();
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);

  const inStock = Number(product.stock_quantity ?? 0) > 0;
  const detailUrl = productDetailPath(product.id);
  const categoryName = product.category?.name || 'Campus Item';
  const sellerName =
    product.seller?.store_name || product.seller?.full_name || 'Verified Campus Seller';

  async function handleAddToCart() {
    if (!isAuthenticated) {
      navigate(ROUTES.LOGIN);
      return;
    }
    setAdding(true);
    const { error } = await addToCart(product.id, 1);
    setAdding(false);

    if (error) {
      onAdded?.({ error: error.message });
      return;
    }

    window.dispatchEvent(new Event('gbi-cart-updated'));
    onAdded?.({ message: `Added "${product.title}" to cart.` });
  }

  return (
    <article className="product-card">
      <div className="product-image">
        <Link to={detailUrl} className="product-image-link">
          <img
            src={product.image_url || NEUTRAL_PRODUCT_PLACEHOLDER}
            alt={product.title}
            loading="lazy"
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = NEUTRAL_PRODUCT_PLACEHOLDER;
            }}
          />
        </Link>
        <span className={`product-badge ${inStock ? '' : 'product-badge--out'}`}>
          {inStock ? `${product.stock_quantity} in stock` : 'Out of stock'}
        </span>
      </div>

      <div className="product-info">
        <p className="product-category">{categoryName}</p>
        <h3 className="product-name">
          <Link to={detailUrl}>{product.title}</Link>
        </h3>
        <p className="product-seller-meta">{sellerName}</p>

        <div className="product-bottom">
          <span className="product-price">{formatPrice(product.price)}</span>
          {!isAdmin ? (
            <button
              type="button"
              className="add-cart-btn"
              disabled={!inStock || adding}
              onClick={handleAddToCart}
              aria-label={inStock ? `Add ${product.title} to cart` : `${product.title} out of stock`}
              title={inStock ? 'Add to Cart' : 'Out of Stock'}
            >
              <span className="material-symbols-rounded" aria-hidden="true">
                {adding ? 'hourglass_top' : 'add_shopping_cart'}
              </span>
            </button>
          ) : null}
        </div>
      </div>
    </article>
  );
}
