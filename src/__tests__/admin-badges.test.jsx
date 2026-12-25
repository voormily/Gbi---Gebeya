/**
 * Admin Unviewed Process Badges Test Suite
 *
 * Verifies the Cart-style terracotta count badges for unviewed admin items:
 * - `countUnseenItems` and `markItemsSeen` track viewed IDs per admin user and section in `localStorage`,
 *   ignoring duplicates and dispatching `ADMIN_BADGE_EVENT` only when new IDs are marked seen.
 * - `Navbar` displays per-section unviewed badges on Seller Approvals, Order Oversight, and Appeals
 *   plus the combined total on the Admin header shortcut, and clears them once marked seen.
 */
import { act, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Navbar from '../components/layout/Navbar.jsx';
import { AuthContext } from '../features/auth/authContext.js';
import {
  ADMIN_BADGE_EVENT,
  countUnseenItems,
  markItemsSeen,
} from '../utils/adminBadges.js';

vi.mock('../services/sellerService.js', () => ({
  listSellerApplications: vi.fn().mockResolvedValue({
    data: [{ user_id: 'seller-1', approval_status: 'pending' }],
    error: null,
  }),
}));

vi.mock('../services/orderService.js', () => ({
  listAllOrders: vi.fn().mockResolvedValue({
    data: [
      { id: 'order-1', status: 'pending' },
      { id: 'order-2', status: 'pending' },
    ],
    error: null,
  }),
  listSellerOrderItems: vi.fn().mockResolvedValue({
    data: [
      { order_id: 's-order-1', order_status: 'pending' },
      { order_id: 's-order-1', order_status: 'pending' },
      { order_id: 's-order-2', order_status: 'pending' },
      { order_id: 's-order-3', order_status: 'completed' },
    ],
    error: null,
  }),
}));

vi.mock('../services/appealService.js', () => ({
  listBanAppeals: vi.fn().mockResolvedValue({
    data: [
      { id: 'appeal-1', status: 'received' },
      { id: 'appeal-2', status: 'rejected' },
    ],
    error: null,
  }),
}));

vi.mock('../services/reportService.js', () => ({
  listSellerReports: vi.fn().mockResolvedValue({
    data: [
      { id: 'report-1', status: 'open' },
      { id: 'report-2', status: 'dismissed' },
    ],
    error: null,
  }),
}));

vi.mock('../services/cartService.js', () => ({
  getCart: vi.fn().mockResolvedValue({ data: { itemCount: 0 }, error: null }),
}));

vi.mock('../services/productService.js', () => ({
  listPublicProducts: vi.fn().mockResolvedValue({ data: [], error: null }),
}));

describe('Admin unviewed process badges', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('tracks unseen IDs per admin and dispatches update event on new views', () => {
    const listener = vi.fn();
    window.addEventListener(ADMIN_BADGE_EVENT, listener);

    expect(countUnseenItems('admin-1', 'orders', ['o1', 'o2'])).toBe(2);

    markItemsSeen('admin-1', 'orders', ['o1']);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(countUnseenItems('admin-1', 'orders', ['o1', 'o2'])).toBe(1);

    // Re-marking the same ID is a no-op
    markItemsSeen('admin-1', 'orders', ['o1']);
    expect(listener).toHaveBeenCalledTimes(1);

    // Different admin still has separate seen state
    expect(countUnseenItems('admin-2', 'orders', ['o1', 'o2'])).toBe(2);

    window.removeEventListener(ADMIN_BADGE_EVENT, listener);
  });

  it('renders unviewed count badges on Admin Navbar links and clears them after viewing', async () => {
    render(
      <AuthContext.Provider
        value={{
          user: { id: 'admin-1' },
          profile: {
            id: 'admin-1',
            role: 'admin',
            seller_status: 'none',
            account_status: 'active',
            full_name: 'Admin User',
            email: 'admin@uni.edu',
          },
          isAuthenticated: true,
          isAdmin: true,
          isApprovedSeller: false,
          signOut: vi.fn(),
        }}
      >
        <MemoryRouter>
          <Navbar />
        </MemoryRouter>
      </AuthContext.Provider>
    );

    expect(await screen.findByRole('link', { name: /Admin \(5 unviewed\)/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Seller Approvals/i })).toHaveTextContent('1');
    expect(screen.getByRole('link', { name: /Order Oversight/i })).toHaveTextContent('2');
    expect(screen.getByRole('link', { name: /Appeals/i })).toHaveTextContent('1');
    expect(screen.getByRole('link', { name: /Reports/i })).toHaveTextContent('1');

    act(() => {
      markItemsSeen('admin-1', 'sellers', ['seller-1']);
    });

    await waitFor(() => {
      expect(screen.getByRole('link', { name: /Admin \(4 unviewed\)/i })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /Seller Approvals/i })).not.toHaveTextContent('1');
    });
  });

  it('renders unviewed count badge for distinct pending orders on seller Incoming Orders link', async () => {
    render(
      <AuthContext.Provider
        value={{
          user: { id: 'seller-u1' },
          profile: {
            id: 'seller-u1',
            role: 'seller',
            seller_status: 'approved',
            account_status: 'active',
            full_name: 'Seller User',
            email: 'seller@uni.edu',
          },
          isAuthenticated: true,
          isAdmin: false,
          isApprovedSeller: true,
          signOut: vi.fn(),
        }}
      >
        <MemoryRouter>
          <Navbar />
        </MemoryRouter>
      </AuthContext.Provider>
    );

    const incomingLink = await screen.findByRole('link', { name: /Incoming Orders/i });
    await waitFor(() => {
      expect(incomingLink).toHaveTextContent('2');
    });

    act(() => {
      markItemsSeen('seller-u1', 'seller_orders', ['s-order-1', 's-order-2']);
    });

    await waitFor(() => {
      expect(incomingLink).not.toHaveTextContent('2');
    });
  });
});
