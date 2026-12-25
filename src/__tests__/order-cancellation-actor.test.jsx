/**
 * Order Cancellation Actor Labels Test Suite
 *
 * Verifies that cancelled orders clearly identify who cancelled them across all three role views:
 * - Buyer `OrdersPage`: displays "Cancelled by Seller", "Cancelled by Buyer", "Cancelled by Admin",
 *   generic "Cancelled" (when `cancelled_by_role` is null), and "Ready for Pickup".
 * - Seller `SellerOrdersPage`: renders the "Cancelled by Seller" badge on cancelled orders.
 * - Admin `AdminOrdersPage`: renders the "Cancelled by Seller" badge and reveals the actor role inside Inspect Details.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AdminOrdersPage from '../features/admin/AdminOrdersPage.jsx';
import SellerOrdersPage from '../features/seller/SellerOrdersPage.jsx';
import OrdersPage from '../pages/OrdersPage.jsx';

const {
  listBuyerOrdersMock,
  cancelPendingOrderMock,
  listSellerOrderItemsMock,
  getSellerOrderSellerCountsMock,
  listAllOrdersMock,
  updateOrderStatusMock,
} = vi.hoisted(() => ({
  listBuyerOrdersMock: vi.fn(),
  cancelPendingOrderMock: vi.fn(),
  listSellerOrderItemsMock: vi.fn(),
  getSellerOrderSellerCountsMock: vi.fn(),
  listAllOrdersMock: vi.fn(),
  updateOrderStatusMock: vi.fn(),
}));

vi.mock('../services/orderService.js', () => ({
  listBuyerOrders: listBuyerOrdersMock,
  cancelPendingOrder: cancelPendingOrderMock,
  listSellerOrderItems: listSellerOrderItemsMock,
  getSellerOrderSellerCounts: getSellerOrderSellerCountsMock,
  listAllOrders: listAllOrdersMock,
  updateOrderStatus: updateOrderStatusMock,
}));

describe('Order cancellation actor labels', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows who cancelled each order on the buyer OrdersPage', async () => {
    listBuyerOrdersMock.mockResolvedValue({
      data: [
        {
          id: 'aaaa1111-1111-4111-8111-111111111111',
          status: 'cancelled',
          cancelled_by_role: 'seller',
          fulfillment_method: 'campus_pickup',
          meetup_location: 'Main Library',
          contact_phone: '+251911223344',
          total_amount: 500,
          created_at: '2026-12-20T09:00:00Z',
          items: [],
        },
        {
          id: 'bbbb2222-2222-4222-8222-222222222222',
          status: 'cancelled',
          cancelled_by_role: 'buyer',
          fulfillment_method: 'campus_pickup',
          meetup_location: 'Main Gate',
          contact_phone: '+251911223344',
          total_amount: 300,
          created_at: '2026-12-20T08:00:00Z',
          items: [],
        },
        {
          id: 'cccc3333-3333-4333-8333-333333333333',
          status: 'cancelled',
          cancelled_by_role: 'admin',
          fulfillment_method: 'seller_delivery',
          meetup_location: 'Block 4',
          contact_phone: '+251911223344',
          total_amount: 700,
          created_at: '2026-12-20T07:00:00Z',
          items: [],
        },
        {
          id: 'dddd4444-4444-4444-8444-444444444444',
          status: 'cancelled',
          cancelled_by_role: null,
          fulfillment_method: 'campus_pickup',
          meetup_location: 'Science Building',
          contact_phone: '+251911223344',
          total_amount: 200,
          created_at: '2026-12-20T06:00:00Z',
          items: [],
        },
        {
          id: 'eeee5555-5555-4555-8555-555555555555',
          status: 'ready',
          fulfillment_method: 'campus_pickup',
          meetup_location: 'Main Gate',
          contact_phone: '+251911223344',
          total_amount: 150,
          created_at: '2026-12-20T05:00:00Z',
          items: [],
        },
      ],
      error: null,
    });

    render(
      <MemoryRouter>
        <OrdersPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Cancelled by Seller')).toBeInTheDocument();
    expect(screen.getByText('Cancelled by Buyer')).toBeInTheDocument();
    expect(screen.getByText('Cancelled by Admin')).toBeInTheDocument();
    expect(screen.getByText('Cancelled')).toBeInTheDocument();
    expect(screen.getByText('Ready for Pickup')).toBeInTheDocument();
  });

  it('shows cancellation actor tag on SellerOrdersPage', async () => {
    listSellerOrderItemsMock.mockResolvedValue({
      data: [
        {
          order_item_id: 'oi-1',
          order_id: 'ffff6666-6666-4666-8666-666666666666',
          product_id: 'p1',
          product_title_snapshot: 'Desk Lamp',
          unit_price_at_purchase: 400,
          quantity: 1,
          order_status: 'cancelled',
          cancelled_by_role: 'seller',
          fulfillment_method: 'campus_pickup',
          meetup_location: 'Library',
          contact_phone: '0911223344',
          note: null,
          buyer_name: 'Hanna',
          ordered_at: '2026-12-20T09:00:00Z',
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

    fireEvent.click(await screen.findByRole('tab', { name: /Cancelled/i }));
    expect(await screen.findByText('Cancelled by Seller')).toBeInTheDocument();
  });

  it('shows cancellation actor tag and expanded detail on AdminOrdersPage', async () => {
    listAllOrdersMock.mockResolvedValue({
      data: [
        {
          id: '99991111-1111-4111-8111-111111111111',
          buyer_id: 'buyer-1',
          total_amount: 600,
          fulfillment_method: 'campus_pickup',
          meetup_location: 'Main Library',
          contact_phone: '+251911223344',
          note: null,
          status: 'cancelled',
          cancelled_by_role: 'seller',
          cancelled_at: '2026-12-20T10:00:00Z',
          created_at: '2026-12-20T09:00:00Z',
          updated_at: '2026-12-20T10:00:00Z',
          buyer: { full_name: 'Hanna', email: 'hanna@uni.edu' },
          items: [],
        },
      ],
      error: null,
    });

    render(
      <MemoryRouter>
        <AdminOrdersPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Cancelled by Seller')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Inspect Details/i }));
    expect(screen.getByText(/Cancelled by:/i)).toBeInTheDocument();
    expect(screen.getByText(/^seller$/i)).toBeInTheDocument();
  });
});
