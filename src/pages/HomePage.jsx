/**
 * Storefront Home Page (`/`)
 *
 * Renders the hero banner, top-level category showcase (`topLevelOnly: true`, linking "View All"
 * to `/categories`), and the newest 8 active product listings via `<ProductCard />`.
 * Displays a brief toast notification when a buyer adds an item to the cart.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import EmptyState from '../components/common/EmptyState.jsx';
import ErrorBanner from '../components/common/ErrorBanner.jsx';
import LoadingState from '../components/common/LoadingState.jsx';
import ProductCard from '../components/common/ProductCard.jsx';
import { useAuth } from '../features/auth/useAuth.js';
import { listCategories } from '../services/categoryService.js';
import { listPublicProducts } from '../services/productService.js';
import {
  NEUTRAL_CATEGORY_PLACEHOLDER,
  resolveCategoryImage,
  sortTopLevelCategories,
} from '../utils/categoryImages.js';
import { ROUTES } from '../utils/routes.js';

export default function HomePage() {
  const { isAdmin } = useAuth();
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  useEffect(() => {
    let active = true;

    async function loadHomeData() {
      setLoading(true);
      const [catRes, prodRes] = await Promise.all([
        listCategories({ topLevelOnly: true }),
        listPublicProducts({ limit: 8, sort: 'newest' }),
      ]);

      if (!active) return;

      if (catRes.error) {
        setError(catRes.error.message);
      } else {
        setCategories(sortTopLevelCategories((catRes.data ?? []).filter((cat) => !cat.parent_id)));
      }

      if (prodRes.error) {
        setError((prev) => prev || prodRes.error.message);
      } else {
        setProducts(prodRes.data ?? []);
      }

      setLoading(false);
    }

    loadHomeData();
    return () => {
      active = false;
    };
  }, []);

  function handleCardFeedback({ message, error: cardError }) {
    if (cardError) {
      setError(cardError);
      return;
    }
    setToastMsg(message || '');
    setTimeout(() => setToastMsg(''), 3000);
  }

  return (
    <>
      <section className="hero container">
        <div className="hero-banner">
          <div className="hero-content">
            <div className="hero-eyebrow">Discover GBI Gebeya Campus Marketplace</div>
            <h1>
              Everything You Need on Campus. <span>All in One Place.</span>
            </h1>
            <p>
              Browse textbooks, electronics, dorm essentials, and more from approved sellers across
              your university community.
            </p>
            <div className="hero-buttons">
              <Link to={ROUTES.PRODUCTS} className="btn btn-primary">
                Shop Now
                <span className="material-symbols-rounded" aria-hidden="true">
                  arrow_forward
                </span>
              </Link>
              <a href="#categories" className="btn btn-outline">
                Explore Categories
              </a>
            </div>
          </div>
        </div>
      </section>

      <section className="section container" id="categories">
        <div className="section-heading">
          <div>
            <h2>Explore Categories</h2>
            <p>Find campus essentials organized by category.</p>
          </div>
          <Link to={ROUTES.CATEGORIES} className="btn btn-outline">
            View All
          </Link>
        </div>

        <ErrorBanner message={error} onDismiss={() => setError('')} />

        {loading ? (
          <LoadingState message="Loading campus categories..." />
        ) : categories.length === 0 ? (
          <EmptyState
            icon="category"
            title="No categories available yet"
            description="Categories created by campus administrators will appear here."
          />
        ) : (
          <div className="category-grid">
            {categories.map((cat) => (
              <Link
                key={cat.id}
                to={`${ROUTES.PRODUCTS}?category=${encodeURIComponent(cat.id)}`}
                className="category-card"
              >
                <div className="category-image">
                  <img
                    src={resolveCategoryImage(cat)}
                    alt={cat.name}
                    loading="lazy"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = NEUTRAL_CATEGORY_PLACEHOLDER;
                    }}
                  />
                </div>
                <h3>{cat.name}</h3>
              </Link>
            ))}
          </div>
        )}
      </section>

      {!isAdmin ? (
        <section className="container">
          <div className="promo-strip">
            <div>
              <h2>Have items to sell on campus?</h2>
              <p>Apply to become an approved student seller and reach buyers across campus.</p>
            </div>
            <Link to={ROUTES.SELL} className="btn btn-primary">
              Start Selling
            </Link>
          </div>
        </section>
      ) : null}

      <section className="section container" id="featured">
        <div className="section-heading">
          <div>
            <h2>Recently Added Listings</h2>
            <p>Fresh items published by approved GBI Gebeya sellers.</p>
          </div>
          <Link to={ROUTES.PRODUCTS} className="btn btn-outline">
            Shop All
          </Link>
        </div>

        {toastMsg ? (
          <div className="form-status success" role="status">
            {toastMsg}
          </div>
        ) : null}

        {loading ? (
          <LoadingState message="Loading marketplace listings..." />
        ) : products.length === 0 ? (
          <EmptyState
            icon="storefront"
            title="No listings published yet"
            description="Approved campus sellers can publish products from their Seller Studio."
            actionLabel="Browse Marketplace"
            actionTo={ROUTES.PRODUCTS}
          />
        ) : (
          <div className="product-grid">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} onAdded={handleCardFeedback} />
            ))}
          </div>
        )}
      </section>

      <section className="section container">
        <div className="benefits-grid">
          <div className="benefit-item">
            <div className="benefit-icon">
              <span className="material-symbols-rounded" aria-hidden="true">
                handshake
              </span>
            </div>
            <div>
              <h3>Campus Pickup</h3>
              <p>Coordinate safe meetups directly on campus or seller delivery.</p>
            </div>
          </div>

          <div className="benefit-item">
            <div className="benefit-icon">
              <span className="material-symbols-rounded" aria-hidden="true">
                verified_user
              </span>
            </div>
            <div>
              <h3>Approved Sellers</h3>
              <p>Every seller is reviewed and approved by marketplace admins.</p>
            </div>
          </div>

          <div className="benefit-item">
            <div className="benefit-icon">
              <span className="material-symbols-rounded" aria-hidden="true">
                inventory
              </span>
            </div>
            <div>
              <h3>Live Stock Tracking</h3>
              <p>Atomic checkout verifies stock before confirming your order.</p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
