/**
 * Security Hardening, Multi-Seller Orders, Pagination & Doc Viewer Test Suite
 *
 * Tests safeguards and scalability features across seller, buyer, and admin views:
 * - `SellerOrdersPage`: lets sellers confirm/cancel single-seller pending orders while locking shared multi-seller orders.
 * - `ProductsPage`: paginates catalogs beyond the initial 24 items using "Load More Products" with correct offset/limit.
 * - `AdminSellersPage`: fetches and opens signed URLs for private seller verification documents in a new tab.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AdminSellersPage from '../features/admin/AdminSellersPage.jsx';
import { AuthContext } from '../features/auth/authContext.js';
import SellerOrdersPage from '../features/seller/SellerOrdersPage.jsx';
import ProductsPage from '../pages/ProductsPage.jsx';

const {
  listSellerOrderItemsMock,
  getSellerOrderSellerCountsMock,
  updateOrderStatusMock,
  listPublicProductsPageMock,
  listSellerApplicationsMock,
  getSellerActivitySummaryMock,
  getVerificationDocumentUrlMock,
} = vi.hoisted(() => ({
  listSellerOrderItemsMock: vi.fn(),
  getSellerOrderSellerCountsMock: vi.fn(),
  updateOrderStatusMock: vi.fn(),
  listPublicProductsPageMock: vi.fn(),
  listSellerApplicationsMock: vi.fn(),
  getSellerActivitySummaryMock: vi.fn(),
  getVerificationDocumentUrlMock: vi.fn(),
}));

vi.mock('../services/orderService.js', () => ({
  listSellerOrderItems: listSellerOrderItemsMock,
  getSellerOrderSellerCounts: getSellerOrderSellerCountsMock,
  updateOrderStatus: updateOrderStatusMock,
}));

vi.mock('../services/categoryService.js', () => ({
  listCategories: vi.fn().mockResolvedValue({ data: [], error: null }),
}));

vi.mock('../services/productService.js', () => ({
  listPublicProductsPage: listPublicProductsPageMock,
  listPublicProducts: vi.fn().mockResolvedValue({ data: [], error: null }),
}));

vi.mock('../services/sellerService.js', () => ({
  listSellerApplications: listSellerApplicationsMock,
  getSellerActivitySummary: getSellerActivitySummaryMock,
  reviewSellerApplication: vi.fn().mockResolvedValue({ data: {}, error: null }),
  setUserAccountStatus: vi.fn().mockResolvedValue({ data: {}, error: null }),
}));

vi.mock('../services/storageService.js', () => ({
  getVerificationDocumentUrl: getVerificationDocumentUrlMock,
}));

describe('Security hardening, seller order transitions, pagination & doc viewer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lets a seller confirm a single-seller pending order and locks shared multi-seller orders', async () => {
    listSellerOrderItemsMock.mockResolvedValue({
      data: [
        {
          order_item_id: 'oi-1',
          order_id: 'ord-single-1',
          product_id: 'p1',
          product_title_snapshot: 'Calculus Book',
          unit_price_at_purchase: 500,
          quantity: 1,
          order_status: 'pending',
          fulfillment_method: 'campus_pickup',
          meetup_location: 'Library',
          contact_phone: '0911223344',
          note: null,
          buyer_name: 'Hanna',
          ordered_at: '2026-12-20T09:00:00Z',
        },
        {
          order_item_id: 'oi-2',
          order_id: 'ord-shared-2',
          product_id: 'p2',
          product_title_snapshot: 'USB-C Hub',
          unit_price_at_purchase: 890,
          quantity: 1,
          order_status: 'pending',
          fulfillment_method: 'campus_pickup',
          meetup_location: 'Main Gate',
          contact_phone: '0922334455',
          note: null,
          buyer_name: 'Yonas',
          ordered_at: '2026-12-20T10:00:00Z',
        },
      ],
      error: null,
    });
    getSellerOrderSellerCountsMock.mockResolvedValue({
      data: { 'ord-single-1': 1, 'ord-shared-2': 2 },
      error: null,
    });
    updateOrderStatusMock.mockResolvedValue({ data: { status: 'confirmed' }, error: null });

    render(
      <MemoryRouter>
        <SellerOrdersPage />
      </MemoryRouter>
    );

    expect(await screen.findByText(/Calculus Book/i)).toBeInTheDocument();
    expect(screen.getByText(/Shared order \(2 sellers\)/i)).toBeInTheDocument();

    // Only the single-seller order has Confirm / Cancel buttons
    const confirmBtns = screen.getAllByRole('button', { name: /Confirm Order/i });
    expect(confirmBtns).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: /Cancel Order/i })).toHaveLength(1);

    fireEvent.click(confirmBtns[0]);
    await waitFor(() => {
      expect(updateOrderStatusMock).toHaveBeenCalledWith('ord-single-1', 'confirmed', 'pending');
    });
  });

  it('splits seller orders into Pending, Completed, and Cancelled tabs with badges', async () => {
    window.localStorage.clear();
    listSellerOrderItemsMock.mockResolvedValue({
      data: [
        {
          order_item_id: 'oi-p1',
          order_id: 'ord-pend-1',
          product_id: 'p1',
          product_title_snapshot: 'Pending Notebook',
          unit_price_at_purchase: 200,
          quantity: 1,
          order_status: 'pending',
          fulfillment_method: 'campus_pickup',
          meetup_location: 'Main Gate',
          contact_phone: '0911223344',
          note: null,
          buyer_name: 'Hanna',
          ordered_at: '2026-12-20T09:00:00Z',
        },
        {
          order_item_id: 'oi-r1',
          order_id: 'ord-ready-1',
          product_id: 'p2',
          product_title_snapshot: 'Confirmed Lamp',
          unit_price_at_purchase: 600,
          quantity: 1,
          order_status: 'confirmed',
          fulfillment_method: 'campus_pickup',
          meetup_location: 'Library',
          contact_phone: '0922334455',
          note: null,
          buyer_name: 'Yonas',
          ordered_at: '2026-12-20T10:00:00Z',
        },
        {
          order_item_id: 'oi-c1',
          order_id: 'ord-done-1',
          product_id: 'p3',
          product_title_snapshot: 'Completed Mouse',
          unit_price_at_purchase: 450,
          quantity: 1,
          order_status: 'completed',
          fulfillment_method: 'campus_pickup',
          meetup_location: 'Dorm 4',
          contact_phone: '0933445566',
          note: null,
          buyer_name: 'Dawit',
          ordered_at: '2026-12-19T10:00:00Z',
        },
        {
          order_item_id: 'oi-x1',
          order_id: 'ord-canc-1',
          product_id: 'p4',
          product_title_snapshot: 'Cancelled Kettle',
          unit_price_at_purchase: 800,
          quantity: 1,
          order_status: 'cancelled',
          cancelled_by_role: 'buyer',
          fulfillment_method: 'campus_pickup',
          meetup_location: 'Main Gate',
          contact_phone: '0944556677',
          note: null,
          buyer_name: 'Sara',
          ordered_at: '2026-12-18T10:00:00Z',
        },
      ],
      error: null,
    });
    getSellerOrderSellerCountsMock.mockResolvedValue({ data: {}, error: null });

    render(
      <MemoryRouter>
        <SellerOrdersPage />
      </MemoryRouter>
    );

    expect(await screen.findByText(/Pending Notebook/i)).toBeInTheDocument();
    expect(screen.getByText(/Confirmed Lamp/i)).toBeInTheDocument();
    expect(screen.queryByText(/Completed Mouse/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Cancelled Kettle/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Incoming/i })).not.toBeInTheDocument();

    const pendingTab = screen.getByRole('tab', { name: /Pending/i });
    const completedTab = screen.getByRole('tab', { name: /Completed/i });
    const cancelledTab = screen.getByRole('tab', { name: /Cancelled/i });
    expect(pendingTab).toHaveTextContent('2');
    expect(completedTab).toHaveTextContent('1');
    expect(cancelledTab).toHaveTextContent('1');

    // Clicking Completed clears its badge while Pending stays
    fireEvent.click(completedTab);
    expect(screen.getByText(/Completed Mouse/i)).toBeInTheDocument();
    await waitFor(() => {
      expect(completedTab).not.toHaveTextContent('1');
    });
    expect(pendingTab).toHaveTextContent('2');

    // Clicking Cancelled shows cancelled orders and clears its badge
    fireEvent.click(cancelledTab);
    expect(screen.getByText(/Cancelled Kettle/i)).toBeInTheDocument();
    await waitFor(() => {
      expect(cancelledTab).not.toHaveTextContent('1');
    });
    expect(pendingTab).toHaveTextContent('2');
  });

  it('paginates /products past the initial 24 items with Load More', async () => {
    const firstPage = Array.from({ length: 24 }, (_, i) => ({
      id: `p-${i + 1}`,
      title: `Campus Item ${i + 1}`,
      price: 100 + i,
      stock_quantity: 5,
      image_url: null,
      category: { name: 'Books' },
      seller: { store_name: 'Campus Store' },
    }));
    const secondPage = Array.from({ length: 6 }, (_, i) => ({
      id: `p-${i + 25}`,
      title: `Campus Item ${i + 25}`,
      price: 200 + i,
      stock_quantity: 3,
      image_url: null,
      category: { name: 'Books' },
      seller: { store_name: 'Campus Store' },
    }));

    listPublicProductsPageMock
      .mockResolvedValueOnce({ data: { items: firstPage, totalCount: 30 }, error: null })
      .mockResolvedValueOnce({ data: { items: secondPage, totalCount: 30 }, error: null });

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
        <MemoryRouter>
          <ProductsPage />
        </MemoryRouter>
      </AuthContext.Provider>
    );

    expect(await screen.findByText(/Showing 24 of 30 item\(s\)/i)).toBeInTheDocument();
    const loadMoreBtn = screen.getByRole('button', { name: /Load More Products \(6 remaining\)/i });
    fireEvent.click(loadMoreBtn);

    expect(await screen.findByText('Campus Item 30')).toBeInTheDocument();
    expect(listPublicProductsPageMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ limit: 24, offset: 24 })
    );
    expect(screen.getByText('30 item(s)')).toBeInTheDocument();
  });

  it('opens signed verification document URL from AdminSellersPage', async () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    listSellerApplicationsMock.mockResolvedValue({
      data: [
        {
          user_id: 'u-doc',
          store_name: 'ID Verified Shop',
          campus_pickup_location: 'Main Gate',
          approval_status: 'pending',
          verification_doc_path: 'u-doc/student-id.png',
          applicant: { full_name: 'Sara', email: 'sara@uni.edu', account_status: 'active' },
        },
      ],
      error: null,
    });
    getSellerActivitySummaryMock.mockResolvedValue({ data: {}, error: null });
    getVerificationDocumentUrlMock.mockResolvedValue({
      data: 'https://example.supabase.co/storage/v1/object/sign/seller-verification-docs/u-doc/student-id.png?token=abc',
      error: null,
    });

    render(
      <MemoryRouter>
        <AdminSellersPage />
      </MemoryRouter>
    );

    const viewBtn = await screen.findByRole('button', { name: /View Verification Document/i });
    fireEvent.click(viewBtn);

    await waitFor(() => {
      expect(getVerificationDocumentUrlMock).toHaveBeenCalledWith('u-doc/student-id.png');
      expect(openSpy).toHaveBeenCalledWith(
        expect.stringContaining('student-id.png'),
        '_blank',
        'noopener,noreferrer'
      );
    });
    openSpy.mockRestore();
  });
});
