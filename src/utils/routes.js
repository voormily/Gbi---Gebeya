/**
 * Route Path Constants & Builders (`routes.js`)
 *
 * Defines every client-side URL path in `ROUTES` so `App.jsx`, `Navbar`, `Footer`, and redirects
 * stay consistent. Use `productDetailPath(id)` and `sellerProductEditPath(id)` for dynamic routes.
 */
export const ROUTES = {
  HOME: '/',
  CATEGORIES: '/categories',
  PRODUCTS: '/products',
  PRODUCT_DETAIL: '/products/:id',
  LOGIN: '/login',
  REGISTER: '/register',
  VERIFY_EMAIL: '/verify-email',
  FORGOT_PASSWORD: '/forgot-password',
  RESET_PASSWORD: '/reset-password',
  PROFILE: '/profile',
  CART: '/cart',
  CHECKOUT: '/checkout',
  ORDERS: '/orders',
  SELL: '/sell',
  SELLER_DASHBOARD: '/seller/dashboard',
  SELLER_PRODUCTS: '/seller/products',
  SELLER_PRODUCT_NEW: '/seller/products/new',
  SELLER_PRODUCT_EDIT: '/seller/products/:id/edit',
  SELLER_ORDERS: '/seller/orders',
  ADMIN: '/admin',
  ADMIN_SELLERS: '/admin/sellers',
  ADMIN_CATEGORIES: '/admin/categories',
  ADMIN_ORDERS: '/admin/orders',
  ADMIN_APPEALS: '/admin/appeals',
  ADMIN_REPORTS: '/admin/reports',
  ADMIN_USERS: '/admin/users',
  PRIVACY_POLICY: '/privacy-policy',
  USER_AGREEMENT: '/user-agreement',
  CONTACT_DEV: '/contact-dev',
};

export function productDetailPath(id) {
  return `/products/${id}`;
}

export function sellerProductEditPath(id) {
  return `/seller/products/${id}/edit`;
}
