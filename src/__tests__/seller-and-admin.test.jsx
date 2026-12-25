/**
 * Seller & Admin Workflows Test Suite (GGB-27, GGB-66, GGB-69, GGB-84, GGB-85, GGB-87, GGB-99, GGB-104)
 *
 * Covers merchant onboarding, store display, product form validation, and admin management screens:
 * - `validateImageFile`: enforcing JPEG/PNG/WebP MIME types and the 2 MB size cap.
 * - `SellerApplyPage`: displaying rejection reasons with reapply flow, pending "Under Review" screen,
 *   onboarding checklist, locked read-only verified Work Email, and inline phone/field validation errors.
 * - `AdminSellersPage`: approving pending applications, displaying seller activity stats (listings, order links),
 *   and requiring a reason before suspending/banning an account.
 * - `AdminDashboardPage`: rendering platform metrics as clickable links to their management views.
 * - `AdminCategoriesPage`: inline renaming of existing categories.
 * - `ProductDetailPage`: showing seller bio and store delivery availability.
 * - `SellerProductFormPage`: displaying inline field-level validation errors on invalid submit.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import AdminCategoriesPage from '../features/admin/AdminCategoriesPage.jsx';
import AdminDashboardPage from '../features/admin/AdminDashboardPage.jsx';
import AdminSellersPage from '../features/admin/AdminSellersPage.jsx';
import { AuthContext } from '../features/auth/authContext.js';
import SellerApplyPage from '../features/seller/SellerApplyPage.jsx';
import SellerProductFormPage from '../features/seller/SellerProductFormPage.jsx';
import ProductDetailPage from '../pages/ProductDetailPage.jsx';
import { validateImageFile } from '../services/storageService.js';

vi.mock('../services/sellerService.js', () => ({
  getMySellerApplication: vi.fn().mockResolvedValue({
    data: {
      user_id: 'u2',
      store_name: 'Dorm 4 Tech',
      campus_pickup_location: 'Student Union',
      approval_status: 'rejected',
      rejection_reason: 'Incomplete campus pickup details.',
    },
    error: null,
  }),
  submitSellerApplication: vi.fn(),
  updateSellerStoreProfile: vi.fn(),
  listSellerApplications: vi.fn().mockResolvedValue({
    data: [
      {
        user_id: 'u-pending',
        store_name: 'Engineering Books',
        campus_pickup_location: 'Library Gate',
        approval_status: 'pending',
        applicant: { full_name: 'Abebe', email: 'abebe@uni.edu' },
      },
    ],
    error: null,
  }),
  reviewSellerApplication: vi
    .fn()
    .mockResolvedValue({ data: { approval_status: 'approved' }, error: null }),
  getSellerActivitySummary: vi.fn().mockResolvedValue({
    data: {
      'u-approved': {
        total_products: 5,
        active_products: 4,
        distinct_orders: 3,
        pending_orders: 1,
        completed_orders: 2,
        cancelled_orders: 0,
        gross_revenue: 2450,
      },
    },
    error: null,
  }),
  setUserAccountStatus: vi
    .fn()
    .mockResolvedValue({ data: { id: 'u-approved', account_status: 'suspended' }, error: null }),
  getAdminDashboardMetrics: vi.fn().mockResolvedValue({
    data: {
      total_users: 42,
      pending_sellers: 3,
      approved_sellers: 7,
      active_products: 19,
      active_categories: 5,
      total_orders: 14,
      recent_orders_7d: 6,
    },
    error: null,
  }),
}));

vi.mock('../services/categoryService.js', () => ({
  listCategories: vi.fn().mockResolvedValue({
    data: [{ id: 'cat-1', name: 'Textbooks', slug: 'textbooks', description: 'Books', is_active: true }],
    error: null,
  }),
  createCategory: vi.fn().mockResolvedValue({ data: {}, error: null }),
  updateCategory: vi.fn().mockResolvedValue({ data: {}, error: null }),
  deleteCategory: vi.fn().mockResolvedValue({ data: true, error: null }),
}));

vi.mock('../services/productService.js', () => ({
  listPublicProducts: vi.fn().mockResolvedValue({ data: [], error: null }),
  getProductById: vi.fn().mockResolvedValue({
    data: {
      id: 'prod-1',
      title: 'Calculus Textbook',
      price: 500,
      stock_quantity: 4,
      category_id: 'cat-1',
      category: { name: 'Textbooks' },
      campus_pickup_available: true,
      seller_delivery_available: true,
      seller: {
        store_name: 'Campus Books',
        campus_location: 'Main Library',
        bio: 'Affordable engineering and math textbooks.',
        delivery_available: true,
      },
    },
    error: null,
  }),
  listSellerProducts: vi.fn().mockResolvedValue({ data: [], error: null }),
  createProduct: vi.fn().mockResolvedValue({ data: { id: 'new-1' }, error: null }),
  updateProduct: vi.fn().mockResolvedValue({ data: { id: 'prod-1' }, error: null }),
}));

describe('Seller & Admin workflows (GGB-99)', () => {
  it('validates product image MIME type and max 2 MB file size', () => {
    const badMime = new File(['hello'], 'doc.pdf', { type: 'application/pdf' });
    expect(validateImageFile(badMime)).toMatch(/Only JPEG, PNG, and WebP/i);

    const oversized = { type: 'image/png', size: 3 * 1024 * 1024 };
    expect(validateImageFile(oversized)).toMatch(/2 MB or smaller/i);

    const valid = { type: 'image/jpeg', size: 500 * 1024 };
    expect(validateImageFile(valid)).toBeNull();
  });

  it('displays rejection reason and allows switching to reapply form for rejected sellers', async () => {
    render(
      <AuthContext.Provider
        value={{
          user: { id: 'u2' },
          profile: {
            id: 'u2',
            role: 'buyer',
            seller_status: 'rejected',
            account_status: 'active',
            full_name: 'Dawit Alemayehu',
            email: 'dawit@example.com',
          },
          loading: false,
          isAuthenticated: true,
          isAdmin: false,
          isApprovedSeller: false,
          refreshProfile: vi.fn(),
        }}
      >
        <MemoryRouter>
          <SellerApplyPage />
        </MemoryRouter>
      </AuthContext.Provider>
    );

    expect(await screen.findByText(/Incomplete campus pickup details/i)).toBeInTheDocument();
    const reapplyBtn = screen.getByRole('button', { name: /Reapply Now/i });
    fireEvent.click(reapplyBtn);
    expect(await screen.findByLabelText(/Business \/ Store Name/i)).toBeInTheDocument();
  });

  it('displays Under Review screen for pending merchant applications', async () => {
    const { getMySellerApplication } = await import('../services/sellerService.js');
    getMySellerApplication.mockResolvedValueOnce({
      data: {
        user_id: 'u-wait',
        store_name: 'Campus Stationery',
        campus_pickup_location: 'Main Gate',
        approval_status: 'pending',
      },
      error: null,
    });

    render(
      <AuthContext.Provider
        value={{
          user: { id: 'u-wait' },
          profile: { id: 'u-wait', role: 'buyer', seller_status: 'pending', account_status: 'active' },
          loading: false,
          isAuthenticated: true,
          isAdmin: false,
          isApprovedSeller: false,
          refreshProfile: vi.fn(),
        }}
      >
        <MemoryRouter>
          <SellerApplyPage />
        </MemoryRouter>
      </AuthContext.Provider>
    );

    expect(await screen.findByRole('heading', { name: /Application submitted/i })).toBeInTheDocument();
    expect(screen.getAllByText(/Under Review/i).length).toBeGreaterThan(0);
  });

  it('allows admin to approve a pending seller application', async () => {
    const { reviewSellerApplication } = await import('../services/sellerService.js');

    render(
      <MemoryRouter>
        <AdminSellersPage />
      </MemoryRouter>
    );

    const approveBtn = await screen.findByRole('button', { name: 'Approve' });
    fireEvent.click(approveBtn);

    expect(await screen.findByText(/Seller application approved/i)).toBeInTheDocument();
    expect(reviewSellerApplication).toHaveBeenCalledWith('u-pending', {
      approve: true,
      rejectionReason: '',
    });
  });

  it('renders the seller onboarding checklist for pending applications (GGB-84)', async () => {
    const { getMySellerApplication } = await import('../services/sellerService.js');
    getMySellerApplication.mockResolvedValueOnce({
      data: {
        user_id: 'u-check',
        store_name: 'Lab Kits',
        campus_pickup_location: 'Science Building',
        approval_status: 'pending',
      },
      error: null,
    });

    render(
      <AuthContext.Provider
        value={{
          user: { id: 'u-check' },
          profile: { id: 'u-check', role: 'buyer', seller_status: 'pending', account_status: 'active' },
          loading: false,
          isAuthenticated: true,
          isAdmin: false,
          isApprovedSeller: false,
          refreshProfile: vi.fn(),
        }}
      >
        <MemoryRouter>
          <SellerApplyPage />
        </MemoryRouter>
      </AuthContext.Provider>
    );

    expect(await screen.findByRole('heading', { name: /Onboarding Checklist/i })).toBeInTheDocument();
    expect(screen.getByText(/Administrator reviews and approves your application/i)).toBeInTheDocument();
  });

  it('displays full admin platform metrics as clickable cards (GGB-66)', async () => {
    render(
      <MemoryRouter>
        <AdminDashboardPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Total Users')).toBeInTheDocument();
    expect(screen.getByText('42')).toBeInTheDocument();
    expect(screen.getByText('Active Products')).toBeInTheDocument();
    expect(screen.getByText('19')).toBeInTheDocument();
    expect(screen.getByText('Recent Orders (7d)')).toBeInTheDocument();
    expect(screen.getByText('6')).toBeInTheDocument();
    expect(screen.getByText(/14 total orders/i)).toBeInTheDocument();

    expect(screen.getByRole('link', { name: /Total Users/i })).toHaveAttribute(
      'href',
      '/admin/users'
    );
    expect(screen.getByRole('link', { name: /Pending Seller Requests/i })).toHaveAttribute(
      'href',
      '/admin/sellers?tab=pending'
    );
    expect(screen.getByRole('link', { name: /Approved Campus Sellers/i })).toHaveAttribute(
      'href',
      '/admin/sellers?tab=approved'
    );
    expect(screen.getByRole('link', { name: /Active Products/i })).toHaveAttribute(
      'href',
      '/products'
    );
    expect(screen.getByRole('link', { name: /Active Categories/i })).toHaveAttribute(
      'href',
      '/admin/categories'
    );
    expect(screen.getByRole('link', { name: /Recent Orders \(7d\)/i })).toHaveAttribute(
      'href',
      '/admin/orders'
    );
  });

  it('shows seller activity metrics and allows banning with required reason (GGB-27)', async () => {
    const sellerService = await import('../services/sellerService.js');
    sellerService.listSellerApplications.mockResolvedValueOnce({
      data: [
        {
          user_id: 'u-approved',
          store_name: 'Dawit Electronics',
          campus_pickup_location: 'Main Gate',
          approval_status: 'approved',
          applicant: {
            full_name: 'Dawit',
            email: 'dawit@uni.edu',
            role: 'seller',
            account_status: 'active',
          },
        },
        {
          user_id: 'u-banned',
          store_name: 'Suspended Store',
          campus_pickup_location: 'Dorm 2',
          approval_status: 'approved',
          applicant: {
            full_name: 'Test User',
            email: 'banned@uni.edu',
            role: 'seller',
            account_status: 'suspended',
            suspension_reason: 'Repeated order cancellations',
          },
        },
      ],
      error: null,
    });

    render(
      <MemoryRouter initialEntries={['/admin/sellers?tab=approved']}>
        <AdminSellersPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Dawit Electronics')).toBeInTheDocument();
    expect(screen.getByLabelText(/Activity for Dawit Electronics/i)).toHaveTextContent(
      /4 active \/ 5 total/i
    );
    expect(screen.getByRole('link', { name: /View Orders/i })).toHaveAttribute(
      'href',
      '/admin/orders?search=Dawit%20Electronics'
    );
    expect(
      screen.getByText(/Ban \/ Suspension reason:.*Repeated order cancellations/i)
    ).toBeInTheDocument();

    // Requires a reason before suspending
    fireEvent.click(screen.getByRole('button', { name: /Suspend \/ Ban/i }));
    expect(await screen.findByText(/at least 3 characters/i)).toBeInTheDocument();

    // Fill reason and confirm
    fireEvent.change(screen.getByLabelText(/Ban reason for Dawit Electronics/i), {
      target: { value: 'Fraudulent or misleading listings' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Suspend \/ Ban/i }));
    fireEvent.click(await screen.findByRole('button', { name: /^Suspend Account$/i }));

    expect(await screen.findByText(/has been suspended/i)).toBeInTheDocument();
    expect(sellerService.setUserAccountStatus).toHaveBeenCalledWith({
      userId: 'u-approved',
      status: 'suspended',
      reason: 'Fraudulent or misleading listings',
    });
  });

  it('allows admin to rename an existing category inline (GGB-69)', async () => {
    const { updateCategory } = await import('../services/categoryService.js');

    render(
      <MemoryRouter>
        <AdminCategoriesPage />
      </MemoryRouter>
    );

    const editBtn = await screen.findByRole('button', { name: 'Edit' });
    fireEvent.click(editBtn);

    const nameInput = screen.getByLabelText(/Category Name/i, { selector: '#edit-cat-name-cat-1' });
    fireEvent.change(nameInput, { target: { value: 'Engineering Books' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText(/Category updated/i)).toBeInTheDocument();
    expect(updateCategory).toHaveBeenCalledWith('cat-1', {
      name: 'Engineering Books',
      slug: 'textbooks',
      description: 'Books',
    });
  });

  it('shows seller bio and store delivery availability on product detail page (GGB-85)', async () => {
    render(
      <AuthContext.Provider
        value={{
          user: null,
          profile: null,
          loading: false,
          isAuthenticated: false,
          isAdmin: false,
          isApprovedSeller: false,
        }}
      >
        <MemoryRouter initialEntries={['/products/prod-1']}>
          <Routes>
            <Route path="/products/:id" element={<ProductDetailPage />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    );

    expect(await screen.findByText(/Affordable engineering and math textbooks/i)).toBeInTheDocument();
    expect(screen.getByText(/Store Delivery:/i)).toBeInTheDocument();
  });

  it('shows inline field-level validation errors on product form submit (GGB-87, GGB-104)', async () => {
    const { createProduct } = await import('../services/productService.js');

    render(
      <MemoryRouter>
        <SellerProductFormPage />
      </MemoryRouter>
    );

    const submitBtn = await screen.findByRole('button', { name: /Publish Listing/i });
    fireEvent.change(screen.getByLabelText(/Stock Quantity/i), { target: { value: '-2' } });
    fireEvent.click(submitBtn);

    expect(await screen.findByText(/Product title must be at least 2 characters/i)).toBeInTheDocument();
    expect(screen.getByText(/Please select a category/i)).toBeInTheDocument();
    expect(screen.getByText(/Price must be greater than 0/i)).toBeInTheDocument();
    expect(screen.getByText(/Stock quantity must be a non-negative whole number/i)).toBeInTheDocument();
    expect(createProduct).not.toHaveBeenCalled();
  });

  it('shows inline error directly under invalid phone and clears it when corrected on merchant apply form', async () => {
    const sellerService = await import('../services/sellerService.js');
    sellerService.getMySellerApplication.mockResolvedValueOnce({ data: null, error: null });

    render(
      <AuthContext.Provider
        value={{
          user: { id: 'u-buyer' },
          profile: {
            id: 'u-buyer',
            role: 'buyer',
            seller_status: 'none',
            account_status: 'active',
            full_name: 'Dave A',
            email: 'dave@example.com',
            phone: '',
          },
          loading: false,
          isAuthenticated: true,
          isAdmin: false,
          isApprovedSeller: false,
          refreshProfile: vi.fn(),
        }}
      >
        <MemoryRouter>
          <SellerApplyPage />
        </MemoryRouter>
      </AuthContext.Provider>
    );

    const submitBtn = await screen.findByRole('button', { name: /Submit Application/i });
    const emailInput = screen.getByLabelText(/Work Email/i);
    expect(emailInput).toHaveValue('dave@example.com');
    expect(emailInput).toHaveAttribute('readonly');
    expect(screen.getByText(/Verified from your GBI Gebeya account\./i)).toBeInTheDocument();

    const phoneInput = screen.getByLabelText(/Phone Number/i);

    fireEvent.change(phoneInput, { target: { value: '0999999999999' } });
    fireEvent.click(submitBtn);

    expect(
      await screen.findByText(/Ethiopian phone numbers starting with 09 or 07 must be exactly 10 digits/i)
    ).toBeInTheDocument();
    expect(phoneInput).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText(/Business \/ Store Name must be at least 2 characters/i)).toBeInTheDocument();
    expect(sellerService.submitSellerApplication).not.toHaveBeenCalled();

    // Correcting the phone clears its inline error immediately
    fireEvent.change(phoneInput, { target: { value: '0911223344' } });
    expect(phoneInput).toHaveAttribute('aria-invalid', 'false');
    expect(
      screen.queryByText(/Ethiopian phone numbers starting with 09 or 07 must be exactly 10 digits/i)
    ).not.toBeInTheDocument();
  });
});
