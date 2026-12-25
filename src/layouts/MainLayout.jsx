/**
 * Shared Application Shell Layout (`MainLayout.jsx`)
 *
 * Wraps every route rendered inside `App.jsx` with the skip-to-content accessibility link,
 * persistent `Navbar`, `<Outlet />` main region, and `Footer`.
 *
 * Important: If the signed-in user's account is suspended (`isSuspended === true`), this layout
 * short-circuits and renders `<BannedAccountScreen />` so banned accounts cannot browse or act anywhere.
 */
import { Outlet } from 'react-router-dom';
import BannedAccountScreen from '../components/auth/BannedAccountScreen.jsx';
import Footer from '../components/layout/Footer.jsx';
import Navbar from '../components/layout/Navbar.jsx';
import { useAuth } from '../features/auth/useAuth.js';

export default function MainLayout() {
  const { isSuspended } = useAuth();

  if (isSuspended) {
    return <BannedAccountScreen />;
  }

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <Navbar />

      <main id="main-content" className="app-main" tabIndex={-1}>
        <Outlet />
      </main>

      <Footer />
    </div>
  );
}
