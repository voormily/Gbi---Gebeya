import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ProtectedRoute from '../components/layout/ProtectedRoute.jsx';
import { AuthContext } from '../features/auth/AuthProvider.jsx';
import { ROLES } from '../utils/roles.js';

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
});
