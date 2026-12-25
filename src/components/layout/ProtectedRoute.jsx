/**
 * Role & Auth Route Guard (`ProtectedRoute.jsx`)
 *
 * Wraps protected routes in `App.jsx` and evaluates access in order:
 * 1. Shows `<LoadingState />` while the auth session/profile is initializing.
 * 2. Redirects suspended users to Home (where `MainLayout` displays `<BannedAccountScreen />`).
 * 3. Redirects unauthenticated visitors to `/login` (preserving `state.from`).
 * 4. Blocks roles listed in `disallowRoles` (used to keep admins out of buyer/seller flows).
 * 5. Enforces `allowedRoles` (e.g., admin-only routes).
 * 6. Enforces `requireApprovedSeller` (used for Seller Studio routes).
 */
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../features/auth/useAuth.js';
import { ROUTES } from '../../utils/routes.js';
import LoadingState from '../common/LoadingState.jsx';

export default function ProtectedRoute({
  children,
  allowedRoles = null,
  disallowRoles = null,
  requireApprovedSeller = false,
}) {
  const { loading, isAuthenticated, isSuspended, isAdmin, isApprovedSeller, profile } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <section className="page-section container">
        <LoadingState message="Checking account permissions..." />
      </section>
    );
  }

  if (isSuspended) {
    return <Navigate to={ROUTES.HOME} replace />;
  }

  if (!isAuthenticated) {
    return <Navigate to={ROUTES.LOGIN} state={{ from: location.pathname }} replace />;
  }

  if (disallowRoles && disallowRoles.includes(profile?.role)) {
    return (
      <section className="page-section container">
        <div className="empty-state">
          <span className="material-symbols-rounded" aria-hidden="true">
            admin_panel_settings
          </span>
          <h2>Administrator Account Restriction</h2>
          <p>
            Administrator accounts are dedicated to platform management and cannot buy, sell, or
            apply to become a merchant.
          </p>
          <Link to={isAdmin ? ROUTES.ADMIN : ROUTES.HOME} className="btn btn-primary">
            {isAdmin ? 'Go to Admin Dashboard' : 'Return Home'}
          </Link>
        </div>
      </section>
    );
  }

  if (allowedRoles && !allowedRoles.includes(profile?.role)) {
    return (
      <section className="page-section container">
        <div className="empty-state">
          <span className="material-symbols-rounded" aria-hidden="true">
            lock
          </span>
          <h2>Access Restricted</h2>
          <p>Your account role does not have permission to view this page.</p>
          <Link to={ROUTES.HOME} className="btn btn-primary">
            Return Home
          </Link>
        </div>
      </section>
    );
  }

  if (requireApprovedSeller && !isApprovedSeller) {
    return (
      <section className="page-section container">
        <div className="empty-state">
          <span className="material-symbols-rounded" aria-hidden="true">
            storefront
          </span>
          <h2>Approved Seller Access Required</h2>
          <p>
            Only approved sellers can manage listings or view seller orders. Check your onboarding
            application status to continue.
          </p>
          <Link to={ROUTES.SELL} className="btn btn-primary">
            View Seller Status
          </Link>
        </div>
      </section>
    );
  }

  return children;
}
