/**
 * Root Application Router (`App.jsx`)
 *
 * Sets up global `AuthProvider`, React Router (`BrowserRouter`), code-split lazy routes (`Suspense`),
 * and role-based route protection via `<ProtectedRoute />`.
 *
 * Route groups:
 * - Public: Home, Categories, Products, Product Detail, auth pages, and legal/contact pages.
 * - Authenticated buyer (admins blocked with `disallowRoles={[ROLES.ADMIN]}`): Cart, Checkout, Orders, Sell (`/sell`).
 * - Approved seller studio (`requireApprovedSeller`): Dashboard, Products, New/Edit Product, Seller Orders.
 * - Admin panel (`allowedRoles={[ROLES.ADMIN]}`): Dashboard, Sellers, Categories, Orders, Appeals, Users.
 *
 * Note: Add new route paths in `src/utils/routes.js` instead of hardcoding strings here.
 */
import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import LoadingState from './components/common/LoadingState.jsx';
import ProtectedRoute from './components/layout/ProtectedRoute.jsx';
import { AuthProvider } from './features/auth/AuthProvider.jsx';
import MainLayout from './layouts/MainLayout.jsx';
import HomePage from './pages/HomePage.jsx';
import { ROLES } from './utils/roles.js';
import { ROUTES } from './utils/routes.js';

const CategoriesPage = lazy(() => import('./pages/CategoriesPage.jsx'));
const ProductsPage = lazy(() => import('./pages/ProductsPage.jsx'));
const ProductDetailPage = lazy(() => import('./pages/ProductDetailPage.jsx'));
const LoginPage = lazy(() => import('./pages/LoginPage.jsx'));
const RegisterPage = lazy(() => import('./pages/RegisterPage.jsx'));
const VerifyEmailPage = lazy(() => import('./pages/VerifyEmailPage.jsx'));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage.jsx'));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage.jsx'));
const ProfilePage = lazy(() => import('./pages/ProfilePage.jsx'));
const CartPage = lazy(() => import('./pages/CartPage.jsx'));
const CheckoutPage = lazy(() => import('./pages/CheckoutPage.jsx'));
const OrdersPage = lazy(() => import('./pages/OrdersPage.jsx'));
const PrivacyPolicyPage = lazy(() => import('./pages/PrivacyPolicyPage.jsx'));
const UserAgreementPage = lazy(() => import('./pages/UserAgreementPage.jsx'));
const ContactDevPage = lazy(() => import('./pages/ContactDevPage.jsx'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage.jsx'));

const SellerApplyPage = lazy(() => import('./features/seller/SellerApplyPage.jsx'));
const SellerDashboardPage = lazy(() => import('./features/seller/SellerDashboardPage.jsx'));
const SellerProductsPage = lazy(() => import('./features/seller/SellerProductsPage.jsx'));
const SellerProductFormPage = lazy(() => import('./features/seller/SellerProductFormPage.jsx'));
const SellerOrdersPage = lazy(() => import('./features/seller/SellerOrdersPage.jsx'));

const AdminDashboardPage = lazy(() => import('./features/admin/AdminDashboardPage.jsx'));
const AdminSellersPage = lazy(() => import('./features/admin/AdminSellersPage.jsx'));
const AdminCategoriesPage = lazy(() => import('./features/admin/AdminCategoriesPage.jsx'));
const AdminOrdersPage = lazy(() => import('./features/admin/AdminOrdersPage.jsx'));
const AdminAppealsPage = lazy(() => import('./features/admin/AdminAppealsPage.jsx'));
const AdminReportsPage = lazy(() => import('./features/admin/AdminReportsPage.jsx'));
const AdminUsersPage = lazy(() => import('./features/admin/AdminUsersPage.jsx'));

function RouteFallback() {
  return (
    <section className="page-section container">
      <LoadingState message="Loading page..." />
    </section>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route element={<MainLayout />}>
              <Route path={ROUTES.HOME} element={<HomePage />} />
              <Route path={ROUTES.CATEGORIES} element={<CategoriesPage />} />
              <Route path={ROUTES.PRODUCTS} element={<ProductsPage />} />
              <Route path={ROUTES.PRODUCT_DETAIL} element={<ProductDetailPage />} />
              <Route path={ROUTES.LOGIN} element={<LoginPage />} />
              <Route path={ROUTES.REGISTER} element={<RegisterPage />} />
              <Route path={ROUTES.VERIFY_EMAIL} element={<VerifyEmailPage />} />
              <Route path={ROUTES.FORGOT_PASSWORD} element={<ForgotPasswordPage />} />
              <Route path={ROUTES.RESET_PASSWORD} element={<ResetPasswordPage />} />
              <Route path={ROUTES.PRIVACY_POLICY} element={<PrivacyPolicyPage />} />
              <Route path={ROUTES.USER_AGREEMENT} element={<UserAgreementPage />} />
              <Route path={ROUTES.CONTACT_DEV} element={<ContactDevPage />} />

              <Route
                path={ROUTES.PROFILE}
                element={
                  <ProtectedRoute>
                    <ProfilePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path={ROUTES.CART}
                element={
                  <ProtectedRoute disallowRoles={[ROLES.ADMIN]}>
                    <CartPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path={ROUTES.CHECKOUT}
                element={
                  <ProtectedRoute disallowRoles={[ROLES.ADMIN]}>
                    <CheckoutPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path={ROUTES.ORDERS}
                element={
                  <ProtectedRoute disallowRoles={[ROLES.ADMIN]}>
                    <OrdersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path={ROUTES.SELL}
                element={
                  <ProtectedRoute disallowRoles={[ROLES.ADMIN]}>
                    <SellerApplyPage />
                  </ProtectedRoute>
                }
              />

              <Route
                path={ROUTES.SELLER_DASHBOARD}
                element={
                  <ProtectedRoute disallowRoles={[ROLES.ADMIN]} requireApprovedSeller>
                    <SellerDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path={ROUTES.SELLER_PRODUCTS}
                element={
                  <ProtectedRoute disallowRoles={[ROLES.ADMIN]} requireApprovedSeller>
                    <SellerProductsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path={ROUTES.SELLER_PRODUCT_NEW}
                element={
                  <ProtectedRoute disallowRoles={[ROLES.ADMIN]} requireApprovedSeller>
                    <SellerProductFormPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path={ROUTES.SELLER_PRODUCT_EDIT}
                element={
                  <ProtectedRoute disallowRoles={[ROLES.ADMIN]} requireApprovedSeller>
                    <SellerProductFormPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path={ROUTES.SELLER_ORDERS}
                element={
                  <ProtectedRoute disallowRoles={[ROLES.ADMIN]} requireApprovedSeller>
                    <SellerOrdersPage />
                  </ProtectedRoute>
                }
              />

              <Route
                path={ROUTES.ADMIN}
                element={
                  <ProtectedRoute allowedRoles={[ROLES.ADMIN]}>
                    <AdminDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path={ROUTES.ADMIN_SELLERS}
                element={
                  <ProtectedRoute allowedRoles={[ROLES.ADMIN]}>
                    <AdminSellersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path={ROUTES.ADMIN_CATEGORIES}
                element={
                  <ProtectedRoute allowedRoles={[ROLES.ADMIN]}>
                    <AdminCategoriesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path={ROUTES.ADMIN_ORDERS}
                element={
                  <ProtectedRoute allowedRoles={[ROLES.ADMIN]}>
                    <AdminOrdersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path={ROUTES.ADMIN_APPEALS}
                element={
                  <ProtectedRoute allowedRoles={[ROLES.ADMIN]}>
                    <AdminAppealsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path={ROUTES.ADMIN_REPORTS}
                element={
                  <ProtectedRoute allowedRoles={[ROLES.ADMIN]}>
                    <AdminReportsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path={ROUTES.ADMIN_USERS}
                element={
                  <ProtectedRoute allowedRoles={[ROLES.ADMIN]}>
                    <AdminUsersPage />
                  </ProtectedRoute>
                }
              />

              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  );
}
