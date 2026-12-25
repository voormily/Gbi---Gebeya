/**
 * Global Navigation Bar & Live Product Search (`Navbar.jsx`)
 *
 * Renders the top announcement bar, brand logo, debounced live product search autocomplete
 * (available/in-stock items with keyboard navigation), role-aware header actions (profile avatar,
 * Orders, Cart badge synced via `gbi-cart-updated`, Admin shortcut, Sign Out), mobile drawer toggle,
 * and secondary primary navigation showing Buyer, Seller Studio, or Admin links based on role.
 */
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../features/auth/useAuth.js';
import { listBanAppeals } from '../../services/appealService.js';
import { getCart } from '../../services/cartService.js';
import { listAllOrders, listSellerOrderItems } from '../../services/orderService.js';
import { listPublicProducts } from '../../services/productService.js';
import { listSellerReports } from '../../services/reportService.js';
import { listSellerApplications } from '../../services/sellerService.js';
import { ADMIN_BADGE_EVENT, countUnseenItems } from '../../utils/adminBadges.js';
import { NEUTRAL_PRODUCT_PLACEHOLDER } from '../../utils/categoryImages.js';
import { formatPrice, getUserInitials } from '../../utils/roles.js';
import { productDetailPath, ROUTES } from '../../utils/routes.js';

export default function Navbar() {
  const { isAuthenticated, isAdmin, isApprovedSeller, profile, signOut } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [cartCount, setCartCount] = useState(0);
  const [sellerOrderCount, setSellerOrderCount] = useState(0);
  const [adminBadges, setAdminBadges] = useState({
    sellers: 0,
    orders: 0,
    appeals: 0,
    reports: 0,
    total: 0,
  });
  const [searchParams] = useSearchParams();
  const urlSearch = searchParams.get('search') || '';
  const [searchDraft, setSearchDraft] = useState(null);
  const searchText = searchDraft ?? urlSearch;
  const [suggestions, setSuggestions] = useState([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(-1);
  const searchWrapRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;

    async function loadCartCount() {
      if (!isAuthenticated || isAdmin) {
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
  }, [isAuthenticated, isAdmin]);

  useEffect(() => {
    let active = true;

    async function loadAdminBadges() {
      if (!isAuthenticated || !isAdmin) {
        if (active) setAdminBadges({ sellers: 0, orders: 0, appeals: 0, reports: 0, total: 0 });
        return;
      }

      const [sellersRes, ordersRes, appealsRes, reportsRes] = await Promise.all([
        listSellerApplications({ status: 'pending' }),
        listAllOrders({ status: 'pending' }),
        listBanAppeals(),
        listSellerReports(),
      ]);
      if (!active) return;

      const adminId = profile?.id;
      const sellers = sellersRes.error
        ? 0
        : countUnseenItems(
            adminId,
            'sellers',
            (sellersRes.data ?? []).map((app) => app.user_id)
          );
      const orders = ordersRes.error
        ? 0
        : countUnseenItems(
            adminId,
            'orders',
            (ordersRes.data ?? []).map((order) => order.id)
          );
      const appeals = appealsRes.error
        ? 0
        : countUnseenItems(
            adminId,
            'appeals',
            (appealsRes.data ?? [])
              .filter((appeal) => appeal.status === 'received')
              .map((appeal) => appeal.id)
          );
      const reports = reportsRes.error
        ? 0
        : countUnseenItems(
            adminId,
            'reports',
            (reportsRes.data ?? [])
              .filter((report) => report.status === 'open')
              .map((report) => report.id)
          );

      setAdminBadges({
        sellers,
        orders,
        appeals,
        reports,
        total: sellers + orders + appeals + reports,
      });
    }

    loadAdminBadges();
    const handleBadgeUpdate = () => loadAdminBadges();
    window.addEventListener(ADMIN_BADGE_EVENT, handleBadgeUpdate);

    return () => {
      active = false;
      window.removeEventListener(ADMIN_BADGE_EVENT, handleBadgeUpdate);
    };
  }, [isAuthenticated, isAdmin, profile?.id]);

  useEffect(() => {
    let active = true;

    async function loadSellerOrderBadge() {
      if (!isAuthenticated || isAdmin || !isApprovedSeller) {
        if (active) setSellerOrderCount(0);
        return;
      }

      const { data, error } = await listSellerOrderItems();
      if (!active) return;

      if (error) {
        setSellerOrderCount(0);
        return;
      }

      const pendingOrderIds = [
        ...new Set(
          (data ?? [])
            .filter((item) => item.order_status === 'pending')
            .map((item) => item.order_id)
            .filter(Boolean)
        ),
      ];
      setSellerOrderCount(countUnseenItems(profile?.id, 'seller_orders', pendingOrderIds));
    }

    loadSellerOrderBadge();
    const handleBadgeUpdate = () => loadSellerOrderBadge();
    window.addEventListener(ADMIN_BADGE_EVENT, handleBadgeUpdate);

    return () => {
      active = false;
      window.removeEventListener(ADMIN_BADGE_EVENT, handleBadgeUpdate);
    };
  }, [isAuthenticated, isAdmin, isApprovedSeller, profile?.id]);

  useEffect(() => {
    function handleClickOutside(event) {
      if (searchWrapRef.current && !searchWrapRef.current.contains(event.target)) {
        setSuggestionsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const trimmed = (searchDraft ?? '').trim();
    if (!trimmed) {
      return undefined;
    }

    let active = true;

    const timerId = window.setTimeout(async () => {
      setSuggestionsLoading(true);
      const { data, error } = await listPublicProducts({
        search: trimmed,
        inStockOnly: true,
        limit: 6,
      });
      if (!active) return;
      setSuggestionsLoading(false);
      if (!error) {
        setSuggestions(data ?? []);
        setActiveSuggestionIdx(-1);
      } else {
        setSuggestions([]);
      }
    }, 200);

    return () => {
      active = false;
      window.clearTimeout(timerId);
    };
  }, [searchDraft]);

  function handleSearchChange(value) {
    setSearchDraft(value);
    if (!value.trim()) {
      setSuggestions([]);
      setSuggestionsOpen(false);
      setSuggestionsLoading(false);
    } else {
      setSuggestionsLoading(true);
      setSuggestionsOpen(true);
    }
  }

  function handleSelectSuggestion(product) {
    setSuggestionsOpen(false);
    setSearchDraft(null);
    setMenuOpen(false);
    navigate(productDetailPath(product.id));
  }

  function handleSearchKeyDown(event) {
    if (!suggestionsOpen || suggestions.length === 0) {
      if (event.key === 'Escape') {
        setSuggestionsOpen(false);
      }
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveSuggestionIdx((prev) => (prev + 1) % suggestions.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveSuggestionIdx((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (event.key === 'Escape') {
      setSuggestionsOpen(false);
    } else if (event.key === 'Enter' && activeSuggestionIdx >= 0) {
      event.preventDefault();
      handleSelectSuggestion(suggestions[activeSuggestionIdx]);
    }
  }

  function handleSearchSubmit(event) {
    event.preventDefault();
    const trimmed = searchText.trim();
    const target = trimmed
      ? `${ROUTES.PRODUCTS}?search=${encodeURIComponent(trimmed)}`
      : ROUTES.PRODUCTS;
    setSearchDraft(null);
    setSuggestionsOpen(false);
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

          <div className="search-box-wrap" ref={searchWrapRef}>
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
                autoComplete="off"
                aria-autocomplete="list"
                aria-expanded={suggestionsOpen}
                aria-controls="header-search-suggestions"
                value={searchText}
                onChange={(e) => handleSearchChange(e.target.value)}
                onFocus={() => {
                  if (searchText.trim() && (suggestions.length > 0 || suggestionsLoading)) {
                    setSuggestionsOpen(true);
                  }
                }}
                onKeyDown={handleSearchKeyDown}
                placeholder="Search textbooks, electronics, dorm essentials..."
              />
            </form>

            {suggestionsOpen && searchText.trim() ? (
              <div
                id="header-search-suggestions"
                className="search-suggestions"
                role="listbox"
                aria-label="Available product suggestions"
              >
                {suggestionsLoading ? (
                  <div className="search-suggestions__status">Searching available products...</div>
                ) : suggestions.length === 0 ? (
                  <div className="search-suggestions__status">
                    No available products matching &ldquo;{searchText.trim()}&rdquo;
                  </div>
                ) : (
                  <>
                    {suggestions.map((item, idx) => (
                      <button
                        key={item.id}
                        type="button"
                        role="option"
                        aria-selected={idx === activeSuggestionIdx}
                        className={`search-suggestion-item ${idx === activeSuggestionIdx ? 'is-active' : ''}`}
                        onClick={() => handleSelectSuggestion(item)}
                      >
                        <img
                          src={item.image_url || NEUTRAL_PRODUCT_PLACEHOLDER}
                          alt=""
                          className="search-suggestion-item__thumb"
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = NEUTRAL_PRODUCT_PLACEHOLDER;
                          }}
                        />
                        <span className="search-suggestion-item__body">
                          <span className="search-suggestion-item__title">{item.title}</span>
                          <span className="search-suggestion-item__meta">
                            {item.category?.name || 'Marketplace'} · {item.stock_quantity} in stock
                          </span>
                        </span>
                        <span className="search-suggestion-item__price">
                          {formatPrice(item.price)}
                        </span>
                      </button>
                    ))}
                    <button
                      type="button"
                      className="search-suggestion-footer"
                      onClick={handleSearchSubmit}
                    >
                      View all results for &ldquo;{searchText.trim()}&rdquo;
                    </button>
                  </>
                )}
              </div>
            ) : null}
          </div>

          <div className="header-actions">
            {isAuthenticated ? (
              <>
                <Link
                  to={ROUTES.PROFILE}
                  className="header-action"
                  onClick={() => setMenuOpen(false)}
                >
                  {profile?.profile_image_url ? (
                    <img src={profile.profile_image_url} alt="" className="header-avatar" />
                  ) : (
                    <span className="header-avatar-initials" aria-hidden="true">
                      {getUserInitials(profile?.full_name, profile?.email)}
                    </span>
                  )}
                  <span className="action-label">
                    {profile?.full_name?.split(' ')[0] || 'Account'}
                  </span>
                </Link>

                {!isAdmin ? (
                  <>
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
                  </>
                ) : (
                  <Link
                    to={ROUTES.ADMIN}
                    className="header-action"
                    onClick={() => setMenuOpen(false)}
                    aria-label={
                      adminBadges.total > 0
                        ? `Admin (${adminBadges.total} unviewed)`
                        : 'Admin'
                    }
                  >
                    <span className="material-symbols-rounded" aria-hidden="true">
                      admin_panel_settings
                    </span>
                    <span className="action-label">Admin</span>
                    {adminBadges.total > 0 ? (
                      <span className="cart-count">{adminBadges.total}</span>
                    ) : null}
                  </Link>
                )}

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
              {isAuthenticated && !isAdmin ? (
                <NavLink to={ROUTES.SELL} onClick={() => setMenuOpen(false)}>
                  {isApprovedSeller ? 'Seller Onboarding' : 'Sell on GBI Gebeya'}
                </NavLink>
              ) : null}
              {!isAdmin && isApprovedSeller ? (
                <>
                  <NavLink to={ROUTES.SELLER_DASHBOARD} onClick={() => setMenuOpen(false)}>
                    Seller Studio
                  </NavLink>
                  <NavLink to={ROUTES.SELLER_PRODUCTS} onClick={() => setMenuOpen(false)}>
                    My Listings
                  </NavLink>
                  <NavLink
                    to={ROUTES.SELLER_ORDERS}
                    className="nav-link--badged"
                    onClick={() => setMenuOpen(false)}
                  >
                    Incoming Orders
                    {sellerOrderCount > 0 ? (
                      <span
                        className="nav-count-badge"
                        aria-label={`${sellerOrderCount} unviewed`}
                      >
                        {sellerOrderCount}
                      </span>
                    ) : null}
                  </NavLink>
                </>
              ) : null}
              {isAdmin ? (
                <>
                  <NavLink to={ROUTES.ADMIN} end onClick={() => setMenuOpen(false)}>
                    Admin Dashboard
                  </NavLink>
                  <NavLink
                    to={ROUTES.ADMIN_SELLERS}
                    className="nav-link--badged"
                    onClick={() => setMenuOpen(false)}
                  >
                    Seller Approvals
                    {adminBadges.sellers > 0 ? (
                      <span
                        className="nav-count-badge"
                        aria-label={`${adminBadges.sellers} unviewed`}
                      >
                        {adminBadges.sellers}
                      </span>
                    ) : null}
                  </NavLink>
                  <NavLink to={ROUTES.ADMIN_CATEGORIES} onClick={() => setMenuOpen(false)}>
                    Categories
                  </NavLink>
                  <NavLink
                    to={ROUTES.ADMIN_ORDERS}
                    className="nav-link--badged"
                    onClick={() => setMenuOpen(false)}
                  >
                    Order Oversight
                    {adminBadges.orders > 0 ? (
                      <span
                        className="nav-count-badge"
                        aria-label={`${adminBadges.orders} unviewed`}
                      >
                        {adminBadges.orders}
                      </span>
                    ) : null}
                  </NavLink>
                  <NavLink
                    to={ROUTES.ADMIN_APPEALS}
                    className="nav-link--badged"
                    onClick={() => setMenuOpen(false)}
                  >
                    Appeals
                    {adminBadges.appeals > 0 ? (
                      <span
                        className="nav-count-badge"
                        aria-label={`${adminBadges.appeals} unviewed`}
                      >
                        {adminBadges.appeals}
                      </span>
                    ) : null}
                  </NavLink>
                  <NavLink
                    to={ROUTES.ADMIN_REPORTS}
                    className="nav-link--badged"
                    onClick={() => setMenuOpen(false)}
                  >
                    Reports
                    {adminBadges.reports > 0 ? (
                      <span
                        className="nav-count-badge"
                        aria-label={`${adminBadges.reports} unviewed`}
                      >
                        {adminBadges.reports}
                      </span>
                    ) : null}
                  </NavLink>
                  <NavLink to={ROUTES.ADMIN_USERS} onClick={() => setMenuOpen(false)}>
                    Accounts
                  </NavLink>
                </>
              ) : null}
            </div>

            {profile ? (
              <span className="nav-role-badge">
                Role: {profile.role}
                {!isAdmin && profile.seller_status !== 'none' ? ` (${profile.seller_status})` : ''}
              </span>
            ) : null}
          </div>
        </nav>
      </header>
    </>
  );
}
