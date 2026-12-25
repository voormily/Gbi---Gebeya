/**
 * Global Site Footer (`Footer.jsx`)
 *
 * Shows brand info, marketplace links, role-aware account/admin navigation (admin links when
 * `isAdmin`, otherwise buyer & seller links), and legal/support links (Privacy Policy, User Agreement, Contact Dev).
 */
import { Link } from 'react-router-dom';
import { useAuth } from '../../features/auth/useAuth.js';
import { ROUTES } from '../../utils/routes.js';

export default function Footer() {
  const { isAdmin } = useAuth();

  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div>
            <Link to={ROUTES.HOME} className="brand footer-brand">
              <span className="brand-icon">
                <img src="/assets/logos/gbi-gebeya-icon.svg" alt="" width="35" height="35" />
              </span>
              GBI <span>Gebeya</span>
            </Link>
            <p className="footer-description">
              A university-focused campus marketplace connecting student buyers, approved campus
              sellers, and marketplace administrators.
            </p>
          </div>

          <div className="footer-column">
            <h3>Marketplace</h3>
            <Link to={ROUTES.HOME}>Home</Link>
            <Link to={ROUTES.PRODUCTS}>Browse All Products</Link>
            <Link to={`${ROUTES.PRODUCTS}?sort=newest`}>New Arrivals</Link>
          </div>

          {isAdmin ? (
            <>
              <div className="footer-column">
                <h3>Administration</h3>
                <Link to={ROUTES.ADMIN}>Admin Dashboard</Link>
                <Link to={ROUTES.ADMIN_SELLERS}>Seller Approvals</Link>
                <Link to={ROUTES.ADMIN_CATEGORIES}>Categories</Link>
                <Link to={ROUTES.ADMIN_ORDERS}>Order Oversight</Link>
                <Link to={ROUTES.ADMIN_APPEALS}>Appeals</Link>
                <Link to={ROUTES.ADMIN_REPORTS}>Listing Reports</Link>
                <Link to={ROUTES.ADMIN_USERS}>Registered Accounts</Link>
              </div>

              <div className="footer-column">
                <h3>Account</h3>
                <Link to={ROUTES.PROFILE}>My Profile</Link>
              </div>
            </>
          ) : (
            <>
              <div className="footer-column">
                <h3>Buyer Account</h3>
                <Link to={ROUTES.CART}>Shopping Cart</Link>
                <Link to={ROUTES.ORDERS}>Order History</Link>
                <Link to={ROUTES.PROFILE}>My Profile</Link>
              </div>

              <div className="footer-column">
                <h3>Campus Sellers</h3>
                <Link to={ROUTES.SELL}>Apply as Seller</Link>
                <Link to={ROUTES.SELLER_DASHBOARD}>Seller Studio</Link>
              </div>
            </>
          )}

          <div className="footer-column">
            <h3>Legal &amp; Support</h3>
            <Link to={ROUTES.PRIVACY_POLICY}>Privacy Policy</Link>
            <Link to={ROUTES.USER_AGREEMENT}>User Agreement</Link>
            <Link to={ROUTES.CONTACT_DEV}>Contact the Dev</Link>
          </div>
        </div>

        <div className="footer-bottom">
          GBI Gebeya  Software Engineering Tools &amp; Practices Group Project
        </div>
      </div>
    </footer>
  );
}
