import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../features/auth/useAuth.js';
import { ROUTES } from '../../utils/routes.js';
import LoadingState from '../common/LoadingState.jsx';

export default function ProtectedRoute({
  children,
  allowedRoles = null,
  requireApprovedSeller = false,
}) {
  const { loading, isAuthenticated, isApprovedSeller, profile } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <section className="page-section container">
        <LoadingState message="Checking account permissions..." />
      </section>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to={ROUTES.LOGIN} state={{ from: location.pathname }} replace />;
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
