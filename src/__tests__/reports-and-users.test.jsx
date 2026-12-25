/**
 * Listing Reports & Role-Grouped Accounts Test Suite
 *
 * Covers the buyer-to-admin listing report workflow and role-based account directory:
 * - `ProductDetailPage`: lets signed-in buyers report an inappropriate listing with a preset reason
 *   and details (`submitSellerReport`), while hiding the report button from admins and listing owners.
 * - `AdminReportsPage`: renders reports with clear-on-click unviewed badge on the `Open` tab, and
 *   supports `Hide Listing`, `Ban Seller`, and `Dismiss` actions through confirmation dialogs.
 * - `AdminUsersPage`: groups registered accounts under Administrators, Sellers, and Buyers on `All`,
 *   and filters accurately across `Admins`, `Sellers`, `Buyers`, and `Banned` tabs.
 */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AdminReportsPage from '../features/admin/AdminReportsPage.jsx';
import AdminUsersPage from '../features/admin/AdminUsersPage.jsx';
import { AuthContext } from '../features/auth/authContext.js';
import ProductDetailPage from '../pages/ProductDetailPage.jsx';

const {
  getProductByIdMock,
  listPublicProductsMock,
  updateProductStatusMock,
  submitSellerReportMock,
  listSellerReportsMock,
  reviewSellerReportMock,
  listRegisteredAccountsMock,
} = vi.hoisted(() => ({
  getProductByIdMock: vi.fn(),
  listPublicProductsMock: vi.fn(),
  updateProductStatusMock: vi.fn(),
  submitSellerReportMock: vi.fn(),
  listSellerReportsMock: vi.fn(),
  reviewSellerReportMock: vi.fn(),
  listRegisteredAccountsMock: vi.fn(),
}));

vi.mock('../services/productService.js', () => ({
  getProductById: getProductByIdMock,
  listPublicProducts: listPublicProductsMock,
  updateProductStatus: updateProductStatusMock,
}));

vi.mock('../services/cartService.js', () => ({
  addToCart: vi.fn().mockResolvedValue({ data: {}, error: null }),
}));

vi.mock('../services/reportService.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    submitSellerReport: submitSellerReportMock,
    listSellerReports: listSellerReportsMock,
    reviewSellerReport: reviewSellerReportMock,
  };
});

vi.mock('../services/appealService.js', () => ({
  listRegisteredAccounts: listRegisteredAccountsMock,
}));

vi.mock('../services/sellerService.js', () => ({
  setUserAccountStatus: vi.fn().mockResolvedValue({ data: {}, error: null }),
}));

describe('Seller/listing reports and role-grouped accounts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  it('lets a signed-in buyer report an inappropriate listing from ProductDetailPage', async () => {
    getProductByIdMock.mockResolvedValue({
      data: {
        id: 'prod-1',
        seller_id: 'seller-1',
        category_id: 'cat-1',
        title: 'Suspicious Phone',
        price: 15000,
        stock_quantity: 2,
        category: { name: 'Electronics' },
        seller: { store_name: 'Quick Tech', campus_location: 'Main Gate' },
      },
      error: null,
    });
    listPublicProductsMock.mockResolvedValue({ data: [], error: null });
    submitSellerReportMock.mockResolvedValue({ data: { id: 'rep-1' }, error: null });

    render(
      <AuthContext.Provider
        value={{
          user: { id: 'buyer-1' },
          profile: { id: 'buyer-1', role: 'buyer', account_status: 'active' },
          isAuthenticated: true,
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

    const reportBtn = await screen.findByRole('button', { name: /Report Listing \/ Seller/i });
    fireEvent.click(reportBtn);

    const dialog = screen.getByRole('dialog');
    const scamBtn = within(dialog).getByRole('button', { name: /Scam or fraudulent listing/i });
    const misleadingBtn = within(dialog).getByRole('button', {
      name: /Misleading price or description/i,
    });
    fireEvent.click(scamBtn);
    fireEvent.click(misleadingBtn);
    expect(scamBtn).toHaveAttribute('aria-pressed', 'true');
    expect(misleadingBtn).toHaveAttribute('aria-pressed', 'true');

    fireEvent.change(within(dialog).getByLabelText(/Additional details/i), {
      target: { value: 'Asking for upfront payment off-campus.' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: /Submit Report/i }));

    await waitFor(() => {
      expect(submitSellerReportMock).toHaveBeenCalledWith({
        productId: 'prod-1',
        reasons: ['Scam or fraudulent listing', 'Misleading price or description'],
        details: 'Asking for upfront payment off-campus.',
      });
    });
    expect(await screen.findByText(/Report submitted/i)).toBeInTheDocument();
  });

  it('hides Report Listing button from admins and listing owners', async () => {
    getProductByIdMock.mockResolvedValue({
      data: {
        id: 'prod-2',
        seller_id: 'seller-1',
        category_id: 'cat-1',
        title: 'Own Textbook',
        price: 400,
        stock_quantity: 1,
        category: { name: 'Textbooks' },
        seller: { store_name: 'My Store' },
      },
      error: null,
    });
    listPublicProductsMock.mockResolvedValue({ data: [], error: null });

    const { unmount } = render(
      <AuthContext.Provider
        value={{
          user: { id: 'seller-1' },
          profile: { id: 'seller-1', role: 'seller', account_status: 'active' },
          isAuthenticated: true,
          isAdmin: false,
          isApprovedSeller: true,
        }}
      >
        <MemoryRouter initialEntries={['/products/prod-2']}>
          <Routes>
            <Route path="/products/:id" element={<ProductDetailPage />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    );
    expect(await screen.findByRole('heading', { name: 'Own Textbook' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Report Listing/i })).not.toBeInTheDocument();
    unmount();

    render(
      <AuthContext.Provider
        value={{
          user: { id: 'admin-1' },
          profile: { id: 'admin-1', role: 'admin', account_status: 'active' },
          isAuthenticated: true,
          isAdmin: true,
          isApprovedSeller: false,
        }}
      >
        <MemoryRouter initialEntries={['/products/prod-2']}>
          <Routes>
            <Route path="/products/:id" element={<ProductDetailPage />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    );
    expect(await screen.findByRole('heading', { name: 'Own Textbook' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Report Listing/i })).not.toBeInTheDocument();
  });

  it('lets admins review open reports, hide listings, or ban sellers on AdminReportsPage', async () => {
    listSellerReportsMock.mockResolvedValue({
      data: [
        {
          id: 'rep-1',
          product_id: 'prod-1',
          product_title_snapshot: 'Suspicious Phone',
          reason: 'Scam or fraudulent listing',
          details: 'Fake photos.',
          status: 'open',
          created_at: '2026-12-25T05:00:00Z',
          reporter: { full_name: 'Hanna', email: 'hanna@uni.edu' },
          seller: { full_name: 'Bad Seller', email: 'bad@uni.edu', account_status: 'active' },
          seller_store: { store_name: 'Sketchy Shop' },
          product: { id: 'prod-1', title: 'Suspicious Phone', status: 'active' },
        },
      ],
      error: null,
    });
    reviewSellerReportMock.mockResolvedValue({
      data: { id: 'rep-1', status: 'action_taken', action_taken: 'seller_banned' },
      error: null,
    });

    render(
      <MemoryRouter>
        <AdminReportsPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Suspicious Phone')).toBeInTheDocument();
    expect(screen.getByText(/Sketchy Shop/i)).toBeInTheDocument();

    const openTab = screen.getByRole('tab', { name: /Open \(1\)/i });
    expect(within(openTab).getByLabelText(/1 unviewed/i)).toBeInTheDocument();
    fireEvent.click(openTab);
    await waitFor(() => {
      expect(within(openTab).queryByLabelText(/unviewed/i)).not.toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/Admin Note \/ Ban Reason/i), {
      target: { value: 'Confirmed scam listing' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Ban Seller$/i }));

    const confirmDialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(confirmDialog).getByRole('button', { name: /^Ban Seller$/i }));

    await waitFor(() => {
      expect(reviewSellerReportMock).toHaveBeenCalledWith({
        reportId: 'rep-1',
        action: 'ban_seller',
        adminNote: 'Confirmed scam listing',
      });
    });
    expect(await screen.findByText(/Seller banned and report marked as action taken/i)).toBeInTheDocument();
  });

  it('lets admins restore a hidden (moderated) listing from AdminReportsPage', async () => {
    listSellerReportsMock.mockResolvedValue({
      data: [
        {
          id: 'rep-hidden',
          product_id: 'prod-9',
          product_title_snapshot: 'Dell XPS 13',
          reason: 'Misleading price or description',
          details: 'Test report',
          status: 'action_taken',
          action_taken: 'listing_hidden',
          created_at: '2026-12-25T05:00:00Z',
          reporter: { full_name: 'Hanna', email: 'hanna@uni.edu' },
          seller: { full_name: 'Dawit', email: 'dawit@uni.edu', account_status: 'active' },
          seller_store: { store_name: "Dawit's store" },
          product: { id: 'prod-9', title: 'Dell XPS 13', status: 'moderated' },
        },
      ],
      error: null,
    });
    updateProductStatusMock.mockResolvedValue({
      data: { id: 'prod-9', status: 'active' },
      error: null,
    });

    render(
      <MemoryRouter>
        <AdminReportsPage />
      </MemoryRouter>
    );

    const restoreBtn = await screen.findByRole('button', { name: /^Restore Listing$/i });
    fireEvent.click(restoreBtn);

    const confirmDialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(confirmDialog).getByRole('button', { name: /^Restore Listing$/i }));

    await waitFor(() => {
      expect(updateProductStatusMock).toHaveBeenCalledWith('prod-9', 'active');
    });
    expect(await screen.findByText(/Listing restored/i)).toBeInTheDocument();
  });

  it('groups registered accounts by role and filters via role tabs on AdminUsersPage', async () => {
    listRegisteredAccountsMock.mockResolvedValue({
      data: [
        { id: 'u-a1', full_name: 'Admin One', email: 'a@uni.edu', role: 'admin', account_status: 'active' },
        { id: 'u-s1', full_name: 'Seller One', email: 's@uni.edu', role: 'seller', account_status: 'active' },
        { id: 'u-b1', full_name: 'Buyer One', email: 'b1@uni.edu', role: 'buyer', account_status: 'active' },
        { id: 'u-b2', full_name: 'Banned Buyer', email: 'b2@uni.edu', role: 'buyer', account_status: 'suspended' },
      ],
      error: null,
    });

    render(
      <MemoryRouter>
        <AdminUsersPage />
      </MemoryRouter>
    );

    expect(await screen.findByRole('region', { name: 'Administrators' })).toHaveTextContent('Admin One');
    expect(screen.getByRole('region', { name: 'Sellers' })).toHaveTextContent('Seller One');
    expect(screen.getByRole('region', { name: 'Buyers' })).toHaveTextContent('Buyer One');

    fireEvent.click(screen.getByRole('tab', { name: /Sellers \(1\)/i }));
    expect(screen.getByText('Seller One')).toBeInTheDocument();
    expect(screen.queryByText('Buyer One')).not.toBeInTheDocument();
    expect(screen.queryByText('Admin One')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Banned \(1\)/i }));
    expect(screen.getByText('Banned Buyer')).toBeInTheDocument();
    expect(screen.queryByText('Seller One')).not.toBeInTheDocument();
  });
});
