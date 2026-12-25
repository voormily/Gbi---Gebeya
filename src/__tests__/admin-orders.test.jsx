/**
 * Admin Order Oversight Test Suite (GGB-71)
 *
 * Verifies the administrator order-management view (`/admin/orders`) and its access controls:
 * - `listAllOrders` rejects invalid order status filters before making a backend query.
 * - `AdminOrdersPage` displays all orders with buyer and seller info, filters by status tabs (Pending/Completed),
 *   expands full order details (ID, notes, line items, seller email), filters via search query, and lets admins
 *   cancel stuck pending orders (only pending orders expose the cancel action) through a confirmation dialog.
 * - `ProtectedRoute` blocks non-admin users (e.g., buyers) from accessing `/admin/orders`.
 *
 * `orderService` list/update functions are mocked with representative multi-status sample orders.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ProtectedRoute from '../components/layout/ProtectedRoute.jsx';
import AdminOrdersPage from '../features/admin/AdminOrdersPage.jsx';
import { AuthContext } from '../features/auth/authContext.js';
import { ROLES } from '../utils/roles.js';
import { ROUTES } from '../utils/routes.js';

const { listAllOrdersMock, updateOrderStatusMock } = vi.hoisted(() => ({
  listAllOrdersMock: vi.fn(),
  updateOrderStatusMock: vi.fn(),
}));

vi.mock('../services/orderService.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    listAllOrders: listAllOrdersMock,
    updateOrderStatus: updateOrderStatusMock,
  };
});

const SAMPLE_ORDERS = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    buyer_id: 'buyer-1',
    total_amount: 1200,
    fulfillment_method: 'campus_pickup',
    meetup_location: 'Main Library Gate',
    contact_phone: '+251911223344',
    note: 'Please call 10 mins before arrival.',
    status: 'pending',
    created_at: '2026-12-20T09:00:00Z',
    updated_at: '2026-12-20T09:00:00Z',
    buyer: {
      id: 'buyer-1',
      full_name: 'Hanna Tesfaye',
      email: 'hanna@uni.edu',
    },
    items: [
      {
        id: 'item-1',
        product_id: 'prod-1',
        seller_id: 'seller-1',
        product_title_snapshot: 'Calculus Early Transcendentals',
        unit_price_at_purchase: 600,
        quantity: 2,
        seller: {
          id: 'seller-1',
          store_name: 'Ethio Campus Books',
          full_name: 'Dawit Alemayehu',
          email: 'dawit@uni.edu',
        },
      },
    ],
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    buyer_id: 'buyer-2',
    total_amount: 950,
    fulfillment_method: 'seller_delivery',
    meetup_location: 'Block 12 Dorm',
    contact_phone: '+251922334455',
    note: null,
    status: 'completed',
    created_at: '2026-12-18T14:30:00Z',
    updated_at: '2026-12-19T10:00:00Z',
    buyer: {
      id: 'buyer-2',
      full_name: 'Yonas Bekele',
      email: 'yonas@uni.edu',
    },
    items: [
      {
        id: 'item-2',
        product_id: 'prod-2',
        seller_id: 'seller-2',
        product_title_snapshot: 'LED Study Desk Lamp',
        unit_price_at_purchase: 950,
        quantity: 1,
        seller: {
          id: 'seller-2',
          store_name: 'Dorm Essentials Hub',
          full_name: 'Samrawit S.',
          email: 'samri@uni.edu',
        },
      },
    ],
  },
];

describe('Admin Order Oversight (GGB-71)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listAllOrdersMock.mockResolvedValue({ data: SAMPLE_ORDERS, error: null });
    updateOrderStatusMock.mockResolvedValue({
      data: { ...SAMPLE_ORDERS[0], status: 'cancelled' },
      error: null,
    });
  });

  it('rejects invalid status filters in the real listAllOrders service helper', async () => {
    const actual = await vi.importActual('../services/orderService.js');
    const result = await actual.listAllOrders({ status: 'bogus_status' });
    expect(result.data).toBeNull();
    expect(result.error?.message).toMatch(/invalid order status filter/i);
  });

  it('filters orders by status, inspects full details, and cancels a stuck pending order', async () => {
    render(
      <MemoryRouter>
        <AdminOrdersPage />
      </MemoryRouter>
    );

    expect(await screen.findByText(/Order #11111111/i)).toBeInTheDocument();
    expect(screen.getByText(/Order #22222222/i)).toBeInTheDocument();
    expect(screen.getByText(/Hanna Tesfaye/i)).toBeInTheDocument();
    expect(screen.getByText(/Ethio Campus Books/i)).toBeInTheDocument();
    expect(screen.getByText(/Yonas Bekele/i)).toBeInTheDocument();

    // Only the pending order should expose a cancel action
    expect(screen.getAllByRole('button', { name: /Cancel Pending Order/i })).toHaveLength(1);

    // Filter to Completed
    fireEvent.click(screen.getByRole('tab', { name: /Completed \(1\)/i }));
    expect(screen.queryByText(/Order #11111111/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Order #22222222/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Cancel Pending Order/i })).not.toBeInTheDocument();

    // Filter back to Pending and inspect details
    fireEvent.click(screen.getByRole('tab', { name: /Pending \(1\)/i }));
    expect(screen.getByText(/Order #11111111/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Inspect Details/i }));
    expect(screen.getByText('11111111-1111-4111-8111-111111111111')).toBeInTheDocument();
    expect(screen.getByText(/Please call 10 mins before arrival\./i)).toBeInTheDocument();
    expect(screen.getByText(/Calculus Early Transcendentals/i)).toBeInTheDocument();
    expect(screen.getByText(/dawit@uni\.edu/i)).toBeInTheDocument();

    // Search filter works
    const searchInput = screen.getByLabelText(/Search marketplace orders/i);
    fireEvent.change(searchInput, { target: { value: 'nonexistent-xyz' } });
    expect(screen.getByText(/No orders match the current filter/i)).toBeInTheDocument();
    fireEvent.change(searchInput, { target: { value: '' } });

    // Cancel stuck pending order via confirmation dialog
    fireEvent.click(screen.getByRole('button', { name: /Cancel Pending Order/i }));
    expect(screen.getByText(/Cancel stuck pending order\?/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Cancel Order$/i }));

    await waitFor(() => {
      expect(updateOrderStatusMock).toHaveBeenCalledWith(
        '11111111-1111-4111-8111-111111111111',
        'cancelled',
        'pending'
      );
    });
    expect(
      await screen.findByText(/Order #11111111 cancelled and reserved product stock restored\./i)
    ).toBeInTheDocument();
  });

  it('blocks non-admin users from accessing /admin/orders', () => {
    render(
      <AuthContext.Provider
        value={{
          user: { id: 'buyer-1' },
          profile: {
            id: 'buyer-1',
            role: 'buyer',
            seller_status: 'none',
            account_status: 'active',
          },
          loading: false,
          isAuthenticated: true,
          isAdmin: false,
          isApprovedSeller: false,
        }}
      >
        <MemoryRouter initialEntries={[ROUTES.ADMIN_ORDERS]}>
          <Routes>
            <Route
              path={ROUTES.ADMIN_ORDERS}
              element={
                <ProtectedRoute allowedRoles={[ROLES.ADMIN]}>
                  <AdminOrdersPage />
                </ProtectedRoute>
              }
            />
            <Route path={ROUTES.HOME} element={<div>Home Fallback</div>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    );

    expect(screen.queryByRole('heading', { name: /Marketplace Orders/i })).not.toBeInTheDocument();
  });
});
