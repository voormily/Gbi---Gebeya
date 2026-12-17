import { BrowserRouter, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/layout/ProtectedRoute.jsx';
import AdminCategoriesPage from './features/admin/AdminCategoriesPage.jsx';
import AdminDashboardPage from './features/admin/AdminDashboardPage.jsx';
import AdminSellersPage from './features/admin/AdminSellersPage.jsx';
import { AuthProvider } from './features/auth/AuthProvider.jsx';
import SellerApplyPage from './features/seller/SellerApplyPage.jsx';
import SellerDashboardPage from './features/seller/SellerDashboardPage.jsx';
import SellerOrdersPage from './features/seller/SellerOrdersPage.jsx';
import SellerProductFormPage from './features/seller/SellerProductFormPage.jsx';
import SellerProductsPage from './features/seller/SellerProductsPage.jsx';
import MainLayout from './layouts/MainLayout.jsx';
import CartPage from './pages/CartPage.jsx';
import CheckoutPage from './pages/CheckoutPage.jsx';
import HomePage from './pages/HomePage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';
import OrdersPage from './pages/OrdersPage.jsx';
import ProductDetailPage from './pages/ProductDetailPage.jsx';
import ProductsPage from './pages/ProductsPage.jsx';
import ProfilePage from './pages/ProfilePage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';
import { ROLES } from './utils/roles.js';
import { ROUTES } from './utils/routes.js';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<MainLayout />}>
            <Route path={ROUTES.HOME} element={<HomePage />} />
            <Route path={ROUTES.PRODUCTS} element={<ProductsPage />} />
            <Route path={ROUTES.PRODUCT_DETAIL} element={<ProductDetailPage />} />
            <Route path={ROUTES.LOGIN} element={<LoginPage />} />
            <Route path={ROUTES.REGISTER} element={<RegisterPage />} />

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
                <ProtectedRoute>
                  <CartPage />
                </ProtectedRoute>
              }
            />
            <Route
              path={ROUTES.CHECKOUT}
              element={
                <ProtectedRoute>
                  <CheckoutPage />
                </ProtectedRoute>
              }
            />
            <Route
              path={ROUTES.ORDERS}
              element={
                <ProtectedRoute>
                  <OrdersPage />
                </ProtectedRoute>
              }
            />
            <Route
              path={ROUTES.SELL}
              element={
                <ProtectedRoute>
                  <SellerApplyPage />
                </ProtectedRoute>
              }
            />

            <Route
              path={ROUTES.SELLER_DASHBOARD}
              element={
                <ProtectedRoute requireApprovedSeller>
                  <SellerDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path={ROUTES.SELLER_PRODUCTS}
              element={
                <ProtectedRoute requireApprovedSeller>
                  <SellerProductsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path={ROUTES.SELLER_PRODUCT_NEW}
              element={
                <ProtectedRoute requireApprovedSeller>
                  <SellerProductFormPage />
                </ProtectedRoute>
              }
            />
            <Route
              path={ROUTES.SELLER_PRODUCT_EDIT}
              element={
                <ProtectedRoute requireApprovedSeller>
                  <SellerProductFormPage />
                </ProtectedRoute>
              }
            />
            <Route
              path={ROUTES.SELLER_ORDERS}
              element={
                <ProtectedRoute requireApprovedSeller>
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

            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
