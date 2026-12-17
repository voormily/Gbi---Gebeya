import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../features/auth/useAuth.js';
import { getCart } from '../../services/cartService.js';
import { ROUTES } from '../../utils/routes.js';

export default function Navbar() {
  const { isAuthenticated, isAdmin, isApprovedSeller, profile, signOut } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [cartCount, setCartCount] = useState(0);
  const [searchParams] = useSearchParams();
  const urlSearch = searchParams.get('search') || '';
  const [searchDraft, setSearchDraft] = useState(null);
  const searchText = searchDraft ?? urlSearch;
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;

    async function loadCartCount() {
      if (!isAuthenticated) {
        if (active) setCartCount(0);
        return;
      }
      const { data } = await getCart();
      if (active) {
        setCartCount(data?.itemCount ?? 0);
      }
    }

    loadCartCount();
    const handleUpdate = () => loadCartCount();
    window.addEventListener('gbi-cart-updated', handleUpdate);

    return () => {
      active = false;
      window.removeEventListener('gbi-cart-updated', handleUpdate);
    };
  }, [isAuthenticated]);

  function handleSearchSubmit(event) {
    event.preventDefault();
    const trimmed = searchText.trim();
    const target = trimmed
      ? `${ROUTES.PRODUCTS}?search=${encodeURIComponent(trimmed)}`
      : ROUTES.PRODUCTS;
    setSearchDraft(null);
    setMenuOpen(false);
    navigate(target);
  }

  async function handleSignOut() {
    await signOut();
    setCartCount(0);
    setMenuOpen(false);
    navigate(ROUTES.HOME);
  }

  return (
    <>
      <div className="announcement-bar">
        Welcome to GBI Gebeya! <span>University campus marketplace for buyers &amp; sellers.</span>
      </div>

      <header className="site-header">
        <div className="container header-main">
          <Link to={ROUTES.HOME} className="brand" onClick={() => setMenuOpen(false)}>
            <span className="brand-icon">
              <img src="/assets/logos/gbi-gebeya-icon.svg" alt="" width="35" height="35" />
            </span>
            GBI <span>Gebeya</span>
          </Link>

          <form
            className="search-box"
            role="search"
            aria-label="Search marketplace"
            onSubmit={handleSearchSubmit}
          >
            <span className="material-symbols-rounded" aria-hidden="true">
              search
            </span>
            <label htmlFor="header-product-search" className="visually-hidden">
              Search campus products
            </label>
            <input
              id="header-product-search"
              type="search"
              value={searchText}
              onChange={(e) => setSearchDraft(e.target.value)}
              placeholder="Search textbooks, electronics, dorm essentials..."
            />
          </form>

          <div className="header-actions">
            {isAuthenticated ? (
              <>
                <Link
                  to={ROUTES.PROFILE}
                  className="header-action"
                  onClick={() => setMenuOpen(false)}
                >
                  <span className="material-symbols-rounded" aria-hidden="true">
                    person
                  </span>
                  <span className="action-label">
                    {profile?.full_name?.split(' ')[0] || 'Account'}
                  </span>
                </Link>

                <Link
                  to={ROUTES.ORDERS}
                  className="header-action"
                  onClick={() => setMenuOpen(false)}
                >
                  <span className="material-symbols-rounded" aria-hidden="true">
                    receipt_long
                  </span>
                  <span className="action-label">Orders</span>
                </Link>

                <Link
                  to={ROUTES.CART}
                  className="header-action"
                  onClick={() => setMenuOpen(false)}
                  aria-label={`Shopping cart (${cartCount} items)`}
                >
                  <span className="material-symbols-rounded" aria-hidden="true">
                    shopping_cart
                  </span>
                  <span className="action-label">Cart</span>
                  {cartCount > 0 ? <span className="cart-count">{cartCount}</span> : null}
                </Link>

                <button
                  type="button"
                  className="header-action"
                  onClick={handleSignOut}
                  aria-label="Sign out"
                >
                  <span className="material-symbols-rounded" aria-hidden="true">
                    logout
                  </span>
                  <span className="action-label">Sign Out</span>
                </button>
              </>
            ) : (
              <>
                <Link
                  to={ROUTES.LOGIN}
                  className="header-action"
                  onClick={() => setMenuOpen(false)}
                >
                  <span className="material-symbols-rounded" aria-hidden="true">
                    login
                  </span>
                  <span className="action-label">Sign In</span>
                </Link>

                <Link
                  to={ROUTES.REGISTER}
                  className="header-action"
                  onClick={() => setMenuOpen(false)}
                >
                  <span className="material-symbols-rounded" aria-hidden="true">
                    person_add
                  </span>
                  <span className="action-label">Register</span>
                </Link>
              </>
            )}

            <button
              type="button"
              className="mobile-menu-btn"
              aria-expanded={menuOpen}
              aria-controls="primary-navigation"
              aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              onClick={() => setMenuOpen((prev) => !prev)}
            >
              <span className="material-symbols-rounded" aria-hidden="true">
                {menuOpen ? 'close' : 'menu'}
              </span>
            </button>
          </div>
        </div>

        <nav
          id="primary-navigation"
          className={`main-nav ${menuOpen ? 'open' : ''}`}
          aria-label="Primary"
        >
          <div className="container nav-links">
            <div className="nav-links-group">
              <NavLink to={ROUTES.HOME} end onClick={() => setMenuOpen(false)}>
                Home
              </NavLink>
              <NavLink to={ROUTES.PRODUCTS} onClick={() => setMenuOpen(false)}>
                Marketplace
              </NavLink>
              {isAuthenticated ? (
                <NavLink to={ROUTES.SELL} onClick={() => setMenuOpen(false)}>
                  {isApprovedSeller ? 'Seller Onboarding' : 'Sell on GBI Gebeya'}
                </NavLink>
              ) : null}
              {isApprovedSeller ? (
                <>
                  <NavLink to={ROUTES.SELLER_DASHBOARD} onClick={() => setMenuOpen(false)}>
                    Seller Studio
                  </NavLink>
                  <NavLink to={ROUTES.SELLER_PRODUCTS} onClick={() => setMenuOpen(false)}>
                    My Listings
                  </NavLink>
                  <NavLink to={ROUTES.SELLER_ORDERS} onClick={() => setMenuOpen(false)}>
                    Incoming Orders
                  </NavLink>
                </>
              ) : null}
              {isAdmin ? (
                <>
                  <NavLink to={ROUTES.ADMIN} end onClick={() => setMenuOpen(false)}>
                    Admin Dashboard
                  </NavLink>
                  <NavLink to={ROUTES.ADMIN_SELLERS} onClick={() => setMenuOpen(false)}>
                    Seller Approvals
                  </NavLink>
                  <NavLink to={ROUTES.ADMIN_CATEGORIES} onClick={() => setMenuOpen(false)}>
                    Categories
                  </NavLink>
                </>
              ) : null}
            </div>

            {profile ? (
              <span className="nav-role-badge">
                Role: {profile.role}
                {profile.seller_status !== 'none' ? ` (${profile.seller_status})` : ''}
              </span>
            ) : null}
          </div>
        </nav>
      </header>
    </>
  );
}
