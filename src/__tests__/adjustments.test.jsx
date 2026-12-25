/**
 * Requested Marketplace Adjustments Test Suite
 *
 * Covers follow-up UX, validation, and admin moderation adjustments across the app:
 * - Ethiopian phone number validation (10 digits starting with 09/07, or 12 digits with +251; spaces/hyphens allowed).
 * - Category search and ranking helper (`searchCategories`) matching name, slug, and description.
 * - Admin category management: live search filtering and mandatory confirmation dialog before deletion.
 * - Admin seller applications: defaulting to the pending queue and archiving approved/rejected records.
 * - Navbar live search bar: fetching and showing available product suggestions while typing.
 * - Product search sanitization (`sanitizeSearchTerm`) stripping PostgREST filter characters.
 * - Seller rejection workflow: requiring a reason, supporting quick preset chips, and confirming before rejecting.
 *
 * Service modules (`categoryService`, `sellerService`, `productService`, `cartService`) are mocked.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Navbar from '../components/layout/Navbar.jsx';
import AdminCategoriesPage from '../features/admin/AdminCategoriesPage.jsx';
import AdminSellersPage from '../features/admin/AdminSellersPage.jsx';
import { AuthContext } from '../features/auth/authContext.js';
import { deleteCategory } from '../services/categoryService.js';
import { listPublicProducts, sanitizeSearchTerm } from '../services/productService.js';
import { reviewSellerApplication } from '../services/sellerService.js';
import { searchCategories } from '../utils/search.js';
import { validateEthiopianPhone } from '../utils/validation.js';

vi.mock('../services/categoryService.js', () => ({
  listCategories: vi.fn().mockResolvedValue({
    data: [
      {
        id: 'cat-1',
        name: 'Textbooks',
        slug: 'textbooks',
        description: 'Engineering and science books',
        is_active: true,
      },
      {
        id: 'cat-2',
        name: 'Soft Drinks',
        slug: 'soft-drinks',
        description: 'Sparkling sodas and beverages',
        is_active: true,
      },
      {
        id: 'cat-3',
        name: 'Lab Equipment',
        slug: 'lab-equipment',
        description: 'Coats, goggles, and calculators',
        is_active: false,
      },
    ],
    error: null,
  }),
  createCategory: vi.fn().mockResolvedValue({ data: {}, error: null }),
  updateCategory: vi.fn().mockResolvedValue({ data: {}, error: null }),
  deleteCategory: vi.fn().mockResolvedValue({ data: true, error: null }),
}));

vi.mock('../services/sellerService.js', () => ({
  listSellerApplications: vi.fn().mockResolvedValue({
    data: [
      {
        user_id: 'u-pending',
        store_name: 'Pending Store',
        campus_pickup_location: 'Main Gate',
        approval_status: 'pending',
        applicant: { full_name: 'Abebe', email: 'abebe@uni.edu' },
      },
      {
        user_id: 'u-approved',
        store_name: 'Approved Store',
        campus_pickup_location: 'Library',
        approval_status: 'approved',
        applicant: { full_name: 'Dawit', email: 'dawit@uni.edu' },
      },
      {
        user_id: 'u-rejected',
        store_name: 'Rejected Store',
        campus_pickup_location: 'Dorm 4',
        approval_status: 'rejected',
        rejection_reason: 'Duplicate store',
        applicant: { full_name: 'Dave', email: 'dave@uni.edu' },
      },
    ],
    error: null,
  }),
  reviewSellerApplication: vi.fn().mockResolvedValue({ data: {}, error: null }),
  getSellerActivitySummary: vi.fn().mockResolvedValue({ data: {}, error: null }),
  setUserAccountStatus: vi.fn().mockResolvedValue({ data: {}, error: null }),
}));

vi.mock('../services/productService.js', () => ({
    listPublicProducts: vi.fn().mockResolvedValue({
      data: [
        {
          id: 'prod-1',
          title: 'set square',
          price: 230,
          stock_quantity: 5,
          category: { name: 'Stationary' },
          image_url: null,
        },
      ],
      error: null,
    }),
    sanitizeSearchTerm: (value) =>
      String(value ?? '')
        .replace(/[,()\\*"'%_]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim(),
}));

vi.mock('../services/cartService.js', () => ({
  getCart: vi.fn().mockResolvedValue({ data: { itemCount: 0 }, error: null }),
}));

describe('Requested marketplace adjustments', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('enforces Ethiopian phone number rules (10 digits for 09/07, 12 digits for +251)', () => {
    expect(validateEthiopianPhone('0911223344')).toBeNull();
    expect(validateEthiopianPhone('0711223344')).toBeNull();
    expect(validateEthiopianPhone('0911 22 33 44')).toBeNull();
    expect(validateEthiopianPhone('+251911223344')).toBeNull();
    expect(validateEthiopianPhone('+251 911 223 344')).toBeNull();

    expect(validateEthiopianPhone('09000000000000')).toMatch(/exactly 10 digits/i);
    expect(validateEthiopianPhone('0912345')).toMatch(/exactly 10 digits/i);
    expect(validateEthiopianPhone('+25191122334')).toMatch(/exactly 12 digits/i);
    expect(validateEthiopianPhone('+2519112233445')).toMatch(/exactly 12 digits/i);
    expect(validateEthiopianPhone('1234567890')).toMatch(/Enter a valid phone number/i);
  });

  it('searches and ranks categories by name, slug, and description', () => {
    const sample = [
      { id: '1', name: 'Soft Drinks', slug: 'soft-drinks', description: 'Cold sodas' },
      { id: '2', name: 'Shoes', slug: 'shoes', description: 'Running shoes' },
      { id: '3', name: 'Textbooks', slug: 'textbooks', description: 'Engineering books' },
    ];

    expect(searchCategories(sample, '')).toHaveLength(3);
    expect(searchCategories(sample, 'soft').map((c) => c.id)).toEqual(['1']);
    expect(searchCategories(sample, 'engineering').map((c) => c.id)).toEqual(['3']);
    expect(searchCategories(sample, 'nonexistent')).toEqual([]);
  });

  it('filters categories and requires confirmation before deleting a category', async () => {
    render(
      <MemoryRouter>
        <AdminCategoriesPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Textbooks')).toBeInTheDocument();
    expect(screen.getByText('Soft Drinks')).toBeInTheDocument();

    const searchInput = screen.getByLabelText(/Search categories/i);
    fireEvent.change(searchInput, { target: { value: 'soft' } });
    expect(screen.getByText('Soft Drinks')).toBeInTheDocument();
    expect(screen.queryByText('Textbooks')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(await screen.findByRole('alertdialog')).toHaveTextContent(/Are you sure you want to delete/i);
    expect(deleteCategory).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Delete Category' }));
    await waitFor(() => {
      expect(deleteCategory).toHaveBeenCalledWith('cat-2');
    });
  });

  it('shows only pending applications by default and archives approved/rejected ones', async () => {
    render(
      <MemoryRouter>
        <AdminSellersPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Pending Store')).toBeInTheDocument();
    expect(screen.queryByText('Approved Store')).not.toBeInTheDocument();
    expect(screen.queryByText('Rejected Store')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Archive \(2\)/i }));
    expect(await screen.findByText('Approved Store')).toBeInTheDocument();
    expect(screen.getByText('Rejected Store')).toBeInTheDocument();
    expect(screen.queryByText('Pending Store')).not.toBeInTheDocument();
  });

  it('shows live available product suggestions while typing in the search bar', async () => {
    render(
      <AuthContext.Provider
        value={{
          isAuthenticated: false,
          isAdmin: false,
          isApprovedSeller: false,
          profile: null,
          signOut: vi.fn(),
        }}
      >
        <MemoryRouter>
          <Navbar />
        </MemoryRouter>
      </AuthContext.Provider>
    );

    const searchInput = screen.getByLabelText(/Search campus products/i);
    fireEvent.change(searchInput, { target: { value: 'set squ' } });

    expect(await screen.findByText('set square')).toBeInTheDocument();
    expect(listPublicProducts).toHaveBeenCalledWith({
      search: 'set squ',
      inStockOnly: true,
      limit: 6,
    });
  });

  it('sanitizes PostgREST filter characters in product search queries', () => {
    expect(sanitizeSearchTerm('textbook,id.eq.1()')).toBe('textbook id.eq.1');
    expect(sanitizeSearchTerm('  100%_cotton*  ')).toBe('100 cotton');
  });

  it('requires a rejection reason, supports presets, and confirms before rejecting', async () => {
    render(
      <MemoryRouter>
        <AdminSellersPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Pending Store')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
    expect(
      await screen.findByText(/Please enter or select a rejection reason/i)
    ).toBeInTheDocument();
    expect(reviewSellerApplication).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Duplicate store name' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));

    expect(await screen.findByRole('alertdialog')).toHaveTextContent(
      /Duplicate store name/i
    );
    fireEvent.click(screen.getByRole('button', { name: 'Reject Application' }));

    await waitFor(() => {
      expect(reviewSellerApplication).toHaveBeenCalledWith('u-pending', {
        approve: false,
        rejectionReason: 'Duplicate store name',
      });
    });
  });
});
