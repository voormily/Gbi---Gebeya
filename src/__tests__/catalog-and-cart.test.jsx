import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../features/auth/AuthProvider.jsx';
import CartPage from '../pages/CartPage.jsx';
import CheckoutPage from '../pages/CheckoutPage.jsx';
import ProductsPage from '../pages/ProductsPage.jsx';

vi.mock('../services/categoryService.js', () => ({
  listCategories: vi.fn().mockResolvedValue({
    data: [{ id: 'cat-1', name: 'Textbooks', slug: 'textbooks' }],
    error: null,
  }),
}));

vi.mock('../services/productService.js', () => ({
  listPublicProducts: vi.fn().mockResolvedValue({
    data: [
      {
        id: 'prod-1',
        title: 'Linear Algebra Textbook',
        price: 450,
        stock_quantity: 3,
        category: { name: 'Textbooks' },
        seller: { store_name: 'Campus Books' },
      },
    ],
    error: null,
  }),
}));

vi.mock('../services/cartService.js', () => ({
  getCart: vi.fn().mockResolvedValue({
    data: {
      items: [
        {
          id: 'c1',
          product_id: 'prod-1',
          quantity: 2,
          line_subtotal: 900,
          product: {
            id: 'prod-1',
            title: 'Linear Algebra Textbook',
            price: 450,
            stock_quantity: 5,
            campus_pickup_available: true,
            seller_delivery_available: false,
          },
        },
      ],
      itemCount: 2,
      totalAmount: 900,
    },
    error: null,
  }),
  addToCart: vi.fn(),
  updateCartItemQuantity: vi.fn(),
  removeFromCart: vi.fn(),
  clearCart: vi.fn(),
}));

vi.mock('../services/orderService.js', () => ({
  createOrderFromCart: vi.fn().mockResolvedValue({ data: { orderId: 'ord-123' }, error: null }),
}));

const authStub = {
  user: { id: 'u1' },
  profile: { id: 'u1', role: 'buyer', full_name: 'Dawit', phone: '0911000000', campus_location: 'Main Campus' },
  loading: false,
  isAuthenticated: true,
  isAdmin: false,
  isApprovedSeller: false,
  signUp: vi.fn(),
  signIn: vi.fn(),
  signOut: vi.fn(),
  refreshProfile: vi.fn(),
};

describe('Catalog, Cart & Checkout flows (GGB-65, GGB-76, GGB-77)', () => {
  it('renders products and categories in the catalog page', async () => {
    render(
      <AuthContext.Provider value={authStub}>
        <MemoryRouter>
          <ProductsPage />
        </MemoryRouter>
      </AuthContext.Provider>
    );

    expect(await screen.findByText('Linear Algebra Textbook')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Textbooks' })).toBeInTheDocument();
  });

  it('displays cart items and calculated total in CartPage', async () => {
    render(
      <AuthContext.Provider value={authStub}>
        <MemoryRouter>
          <CartPage />
        </MemoryRouter>
      </AuthContext.Provider>
    );

    expect(await screen.findByText('Linear Algebra Textbook')).toBeInTheDocument();
    expect(screen.getByText('ETB 900.00')).toBeInTheDocument();
  });

  it('blocks checkout when cart is empty', async () => {
    const { getCart } = await import('../services/cartService.js');
    getCart.mockResolvedValueOnce({
      data: { items: [], itemCount: 0, totalAmount: 0 },
      error: null,
    });

    render(
      <AuthContext.Provider value={authStub}>
        <MemoryRouter>
          <CheckoutPage />
        </MemoryRouter>
      </AuthContext.Provider>
    );

    expect(await screen.findByText(/Cannot checkout an empty cart/i)).toBeInTheDocument();
  });
});
