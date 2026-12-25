/**
 * Route Guards & Role Isolation Test Suite (GGB-34)
 *
 * Ensures authentication and role-based access restrictions behave consistently across routes and UI:
 * - Redirects signed-out users from protected routes to `/login`.
 * - Blocks non-admin buyers from admin-only routes (`allowedRoles={[ROLES.ADMIN]}`).
 * - Blocks pending (unapproved) sellers from seller-only routes (`requireApprovedSeller`).
 * - Allows approved sellers to access seller studio routes.
 * - Blocks admin accounts from buyer/seller routes (`disallowRoles={[ROLES.ADMIN]}`) and links back to `/admin`.
 * - Hides buyer and seller actions (Cart, Orders, Sell link, Add to Cart, Order History, Seller Status)
 *   from administrator accounts across `Navbar`, `ProductCard`, and `ProfilePage`.
 */
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ProductCard from '../components/common/ProductCard.jsx';
import Navbar from '../components/layout/Navbar.jsx';
import ProtectedRoute from '../components/layout/ProtectedRoute.jsx';
import { AuthContext } from '../features/auth/authContext.js';
import ProfilePage from '../pages/ProfilePage.jsx';
import { ROLES } from '../utils/roles.js';

vi.mock('../services/cartService.js', () => ({
  getCart: vi.fn().mockResolvedValue({ data: { itemCount: 0 }, error: null }),
  addToCart: vi.fn(),
}));

function renderWithAuth(authValue, initialEntry, element) {
  return render(
    <AuthContext.Provider value={authValue}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/login" element={<div>Login Page</div>} />
          <Route path="/sell" element={<div>Seller Apply Page</div>} />
          <Route path="/protected" element={element} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>
  );
}

describe('ProtectedRoute role & auth guards (GGB-34)', () => {
  const baseAuth = {
    user: null,
    profile: null,
    loading: false,
    isAuthenticated: false,
    isAdmin: false,
    isApprovedSeller: false,
    signUp: vi.fn(),
    signIn: vi.fn(),
    signOut: vi.fn(),
    refreshProfile: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('redirects signed-out users to /login', () => {
    renderWithAuth(
      baseAuth,
      '/protected',
      <ProtectedRoute>
        <div>Secret</div>
      </ProtectedRoute>
    );

    expect(screen.getByText('Login Page')).toBeInTheDocument();
    expect(screen.queryByText('Secret')).not.toBeInTheDocument();
  });

  it('blocks non-admin buyers from admin routes', () => {
    renderWithAuth(
      {
        ...baseAuth,
        user: { id: 'u1' },
        profile: { id: 'u1', role: ROLES.BUYER, seller_status: 'none', account_status: 'active' },
        isAuthenticated: true,
      },
      '/protected',
      <ProtectedRoute allowedRoles={[ROLES.ADMIN]}>
        <div>Admin Secret</div>
      </ProtectedRoute>
    );

    expect(screen.getByText(/Access Restricted/i)).toBeInTheDocument();
    expect(screen.queryByText('Admin Secret')).not.toBeInTheDocument();
  });

  it('blocks pending sellers from approved seller routes', () => {
    renderWithAuth(
      {
        ...baseAuth,
        user: { id: 'u2' },
        profile: {
          id: 'u2',
          role: ROLES.BUYER,
          seller_status: 'pending',
          account_status: 'active',
        },
        isAuthenticated: true,
        isApprovedSeller: false,
      },
      '/protected',
      <ProtectedRoute requireApprovedSeller>
        <div>Seller Studio</div>
      </ProtectedRoute>
    );

    expect(screen.getByText(/Approved Seller Access Required/i)).toBeInTheDocument();
    expect(screen.queryByText('Seller Studio')).not.toBeInTheDocument();
  });

  it('allows approved sellers into seller routes', () => {
    renderWithAuth(
      {
        ...baseAuth,
        user: { id: 'u3' },
        profile: {
          id: 'u3',
          role: ROLES.SELLER,
          seller_status: 'approved',
          account_status: 'active',
        },
        isAuthenticated: true,
        isApprovedSeller: true,
      },
      '/protected',
      <ProtectedRoute requireApprovedSeller>
        <div>Seller Studio</div>
      </ProtectedRoute>
    );

    expect(screen.getByText('Seller Studio')).toBeInTheDocument();
  });

  it('blocks admin accounts from buyer and seller routes', () => {
    renderWithAuth(
      {
        ...baseAuth,
        user: { id: 'a1' },
        profile: {
          id: 'a1',
          role: ROLES.ADMIN,
          seller_status: 'none',
          account_status: 'active',
        },
        isAuthenticated: true,
        isAdmin: true,
        isApprovedSeller: false,
      },
      '/protected',
      <ProtectedRoute disallowRoles={[ROLES.ADMIN]}>
        <div>Buyer Cart</div>
      </ProtectedRoute>
    );

    expect(screen.getByText(/Administrator Account Restriction/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Go to Admin Dashboard/i })).toHaveAttribute(
      'href',
      '/admin'
    );
    expect(screen.queryByText('Buyer Cart')).not.toBeInTheDocument();
  });

  it('hides buyer and seller actions from admin in Navbar, ProductCard, and ProfilePage', async () => {
    const adminAuth = {
      ...baseAuth,
      user: { id: 'a1' },
      profile: {
        id: 'a1',
        role: ROLES.ADMIN,
        seller_status: 'none',
        account_status: 'active',
        full_name: 'Admin User',
        email: 'admin@example.com',
      },
      isAuthenticated: true,
      isAdmin: true,
      isApprovedSeller: false,
    };

    const { unmount } = render(
      <AuthContext.Provider value={adminAuth}>
        <MemoryRouter>
          <Navbar />
        </MemoryRouter>
      </AuthContext.Provider>
    );

    expect(screen.getByRole('link', { name: /Admin Dashboard/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Seller Approvals/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Categories/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^Cart/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^Orders$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Sell on GBI Gebeya/i })).not.toBeInTheDocument();
    unmount();

    const { unmount: unmountCard } = render(
      <AuthContext.Provider value={adminAuth}>
        <MemoryRouter>
          <ProductCard product={{ id: 'p1', title: 'Textbook', price: 300, stock_quantity: 5 }} />
        </MemoryRouter>
      </AuthContext.Provider>
    );
    expect(screen.queryByRole('button', { name: /Add Textbook to cart/i })).not.toBeInTheDocument();
    unmountCard();

    render(
      <AuthContext.Provider value={adminAuth}>
        <MemoryRouter>
          <ProfilePage />
        </MemoryRouter>
      </AuthContext.Provider>
    );
    expect(screen.getByRole('link', { name: /Go to Admin Dashboard/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /My Order History/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Apply to Become a Seller/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Seller Status/i)).not.toBeInTheDocument();
  });
});
