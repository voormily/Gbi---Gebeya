/**
 * Catalog, Cart, Categories & Checkout Test Suite (GGB-65, GGB-76, GGB-77)
 *
 * Tests core shopper browsing and purchasing flows plus hierarchical category behavior:
 * - `ProductsPage`: renders catalog items and category filter buttons.
 * - `CartPage`: displays cart line items and calculated ETB totals.
 * - `CheckoutPage`: blocks checkout and shows an error when the cart is empty.
 * - `HomePage`: displays only top-level categories (`topLevelOnly: true`) and links "View All" to `/categories`.
 * - `CategoriesPage`: renders collapsed top-level accordions, expands subcategories on click, resolves custom/mapped
 *   category images, falls back cleanly to icons when no photo exists, and checks `getOwnCategoryImage`/`resolveCategoryImage`.
 * - `ProductsPage` with category query param: displays subcategory chips and queries products across parent + child IDs.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../features/auth/authContext.js';
import CartPage from '../pages/CartPage.jsx';
import CategoriesPage from '../pages/CategoriesPage.jsx';
import CheckoutPage from '../pages/CheckoutPage.jsx';
import HomePage from '../pages/HomePage.jsx';
import ProductsPage from '../pages/ProductsPage.jsx';
import {
  NEUTRAL_CATEGORY_PLACEHOLDER,
  SUBCATEGORY_IMAGE_BY_SLUG,
  getOwnCategoryImage,
  resolveCategoryImage,
} from '../utils/categoryImages.js';

vi.mock('../services/categoryService.js', () => ({
  listCategories: vi.fn().mockResolvedValue({
    data: [{ id: 'cat-1', name: 'Textbooks', slug: 'textbooks' }],
    error: null,
  }),
}));

vi.mock('../services/productService.js', () => {
  const sampleItems = [
    {
      id: 'prod-1',
      title: 'Linear Algebra Textbook',
      price: 450,
      stock_quantity: 3,
      category: { name: 'Textbooks' },
      seller: { store_name: 'Campus Books' },
    },
  ];
  return {
    listPublicProducts: vi.fn().mockResolvedValue({ data: sampleItems, error: null }),
    listPublicProductsPage: vi.fn().mockResolvedValue({
      data: { items: sampleItems, totalCount: sampleItems.length },
      error: null,
    }),
  };
});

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

  it('renders only top-level categories on HomePage and links View All to /categories', async () => {
    const { listCategories } = await import('../services/categoryService.js');
    listCategories.mockResolvedValueOnce({
      data: [
        { id: 'cat-textbooks', name: 'Textbooks', slug: 'textbooks', parent_id: null },
        { id: 'cat-clothing', name: 'Clothing', slug: 'clothing', parent_id: null },
        { id: 'sub-tshirts', name: 'T-Shirts', slug: 't-shirts', parent_id: 'cat-clothing' },
      ],
      error: null,
    });

    render(
      <AuthContext.Provider value={authStub}>
        <MemoryRouter>
          <HomePage />
        </MemoryRouter>
      </AuthContext.Provider>
    );

    expect(await screen.findByRole('heading', { name: 'Clothing', level: 3 })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Textbooks', level: 3 })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'T-Shirts', level: 3 })).not.toBeInTheDocument();
    expect(listCategories).toHaveBeenCalledWith({ topLevelOnly: true });

    const viewAllLinks = screen.getAllByRole('link', { name: 'View All' });
    expect(viewAllLinks[0]).toHaveAttribute('href', '/categories');
  });

  it('shows 5 collapsed primary accordions on CategoriesPage and expands nested subcategories with relevant images/icons', async () => {
    const { listCategories } = await import('../services/categoryService.js');
    listCategories.mockResolvedValueOnce({
      data: [
        { id: 'p-text', name: 'Textbooks', slug: 'textbooks', parent_id: null },
        { id: 'p-food', name: 'Food & Snacks', slug: 'food-and-snacks', parent_id: null },
        { id: 'p-elec', name: 'Electronics', slug: 'electronics', parent_id: null },
        { id: 'p-dorm', name: 'Dorm Essentials', slug: 'dorm-essentials', parent_id: null },
        { id: 'p-cloth', name: 'Clothing', slug: 'clothing', parent_id: null },
        {
          id: 's-tshirts',
          name: 'T-Shirts',
          slug: 't-shirts',
          parent_id: 'p-cloth',
          image_url: 'https://example.com/tshirts.jpg',
        },
        { id: 's-shoes', name: 'Shoes', slug: 'shoes', parent_id: 'p-cloth', image_url: null },
        { id: 's-laptops', name: 'Laptops', slug: 'laptops', parent_id: 'p-elec', image_url: null },
      ],
      error: null,
    });

    render(
      <AuthContext.Provider value={authStub}>
        <MemoryRouter>
          <CategoriesPage />
        </MemoryRouter>
      </AuthContext.Provider>
    );

    const headings = await screen.findAllByRole('heading', { level: 2 });
    expect(headings.map((h) => h.textContent)).toEqual([
      'Clothing',
      'Dorm Essentials',
      'Electronics',
      'Food & Snacks',
      'Textbooks',
    ]);

    // Subcategories stay collapsed initially for compact mobile presentation
    expect(screen.queryByRole('link', { name: 'T-Shirts' })).not.toBeInTheDocument();

    // Expand Clothing
    fireEvent.click(screen.getByRole('button', { name: /Clothing/i }));

    expect(screen.getByRole('link', { name: /Browse all Clothing/i })).toHaveAttribute(
      'href',
      '/products?category=p-cloth'
    );

    const tshirtLink = screen.getByRole('link', { name: 'T-Shirts' });
    expect(tshirtLink).toHaveAttribute('href', '/products?category=s-tshirts');
    expect(tshirtLink.querySelector('img')).toHaveAttribute('src', 'https://example.com/tshirts.jpg');

    const shoesLink = screen.getByRole('link', { name: 'Shoes' });
    expect(shoesLink.querySelector('img')).toHaveAttribute(
      'src',
      SUBCATEGORY_IMAGE_BY_SLUG.shoes
    );

    // Expand Electronics — Laptops has no dedicated photo yet, so it renders a clean icon instead of repeating Electronics/textbooks photo
    fireEvent.click(screen.getByRole('button', { name: /Electronics/i }));
    const laptopsLink = screen.getByRole('link', { name: 'Laptops' });
    expect(laptopsLink.querySelector('img')).toBeNull();
    expect(laptopsLink.textContent).toContain('Laptops');

    expect(getOwnCategoryImage({ id: 'unknown', slug: 'mystery-item' })).toBeNull();
    expect(resolveCategoryImage({ id: 'unknown', slug: 'mystery-item' })).toBe(
      NEUTRAL_CATEGORY_PLACEHOLDER
    );
  });

  it('shows subcategory chips and includes all subcategories when a parent is selected in ProductsPage', async () => {
    const { listCategories } = await import('../services/categoryService.js');
    const { listPublicProductsPage } = await import('../services/productService.js');
    listPublicProductsPage.mockClear();

    listCategories.mockResolvedValueOnce({
      data: [
        { id: 'p-cloth', name: 'Clothing', slug: 'clothing', parent_id: null },
        { id: 's-tshirts', name: 'T-Shirts', slug: 't-shirts', parent_id: 'p-cloth' },
        { id: 's-shoes', name: 'Shoes', slug: 'shoes', parent_id: 'p-cloth' },
        { id: 'p-text', name: 'Textbooks', slug: 'textbooks', parent_id: null },
      ],
      error: null,
    });

    render(
      <AuthContext.Provider value={authStub}>
        <MemoryRouter initialEntries={['/products?category=p-cloth']}>
          <ProductsPage />
        </MemoryRouter>
      </AuthContext.Provider>
    );

    expect(await screen.findByRole('button', { name: 'All Clothing' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'T-Shirts' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Shoes' })).toBeInTheDocument();

    await waitFor(() => {
      expect(listPublicProductsPage).toHaveBeenCalledWith(
        expect.objectContaining({
          categoryIds: ['p-cloth', 's-tshirts', 's-shoes'],
        })
      );
    });
  });
});
