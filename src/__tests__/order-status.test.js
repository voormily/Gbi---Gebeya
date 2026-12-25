/**
 * Order Status State Machine Test Suite (GGB-64)
 *
 * Unit-tests order lifecycle rules, display labels, and `updateOrderStatus` service guards:
 * - Allows only valid forward transitions (`pending` -> `confirmed` -> `ready` -> `completed`) and `pending` -> `cancelled`.
 * - Rejects invalid, skipping, backward, self, null, and unknown transitions.
 * - Formats `ready` labels based on fulfillment method ("Ready for Pickup" vs. "Out for Delivery").
 * - Formats `cancelled` labels with the cancellation actor role when available.
 * - Validates missing `orderId`, unknown statuses, and illegal transitions client-side before calling the RPC.
 * - Calls the `update_order_status` RPC with expected parameters and normalizes backend transition errors.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { updateOrderStatus } from '../services/orderService.js';
import {
  canTransitionOrderStatus,
  formatOrderStatusLabel,
  FULFILLMENT_METHODS,
  getAllowedNextOrderStatuses,
  ORDER_STATUS,
} from '../utils/roles.js';

const rpcMock = vi.fn();

vi.mock('../services/supabaseClient.js', () => ({
  isSupabaseConfigured: true,
  supabase: { rpc: (...args) => rpcMock(...args) },
  requireSupabase: () => ({ client: { rpc: (...args) => rpcMock(...args) }, error: null }),
}));

describe('Order Status State Machine (GGB-64)', () => {
  beforeEach(() => {
    rpcMock.mockReset();
  });

  it('allows only the defined forward transitions and pending cancellation', () => {
    expect(canTransitionOrderStatus(ORDER_STATUS.PENDING, ORDER_STATUS.CONFIRMED)).toBe(true);
    expect(canTransitionOrderStatus(ORDER_STATUS.PENDING, ORDER_STATUS.CANCELLED)).toBe(true);
    expect(canTransitionOrderStatus(ORDER_STATUS.CONFIRMED, ORDER_STATUS.READY)).toBe(true);
    expect(canTransitionOrderStatus(ORDER_STATUS.READY, ORDER_STATUS.COMPLETED)).toBe(true);

    expect(getAllowedNextOrderStatuses(ORDER_STATUS.PENDING)).toEqual([
      ORDER_STATUS.CONFIRMED,
      ORDER_STATUS.CANCELLED,
    ]);
    expect(getAllowedNextOrderStatuses(ORDER_STATUS.COMPLETED)).toEqual([]);
    expect(getAllowedNextOrderStatuses(ORDER_STATUS.CANCELLED)).toEqual([]);
  });

  it('rejects invalid, skipping, backward, and self transitions', () => {
    const invalidPairs = [
      [ORDER_STATUS.COMPLETED, ORDER_STATUS.PENDING],
      [ORDER_STATUS.COMPLETED, ORDER_STATUS.CONFIRMED],
      [ORDER_STATUS.CANCELLED, ORDER_STATUS.PENDING],
      [ORDER_STATUS.CANCELLED, ORDER_STATUS.CONFIRMED],
      [ORDER_STATUS.PENDING, ORDER_STATUS.READY],
      [ORDER_STATUS.PENDING, ORDER_STATUS.COMPLETED],
      [ORDER_STATUS.CONFIRMED, ORDER_STATUS.PENDING],
      [ORDER_STATUS.CONFIRMED, ORDER_STATUS.CANCELLED],
      [ORDER_STATUS.READY, ORDER_STATUS.CONFIRMED],
      [ORDER_STATUS.READY, ORDER_STATUS.CANCELLED],
      [ORDER_STATUS.PENDING, ORDER_STATUS.PENDING],
      [null, ORDER_STATUS.CONFIRMED],
      ['unknown', ORDER_STATUS.CONFIRMED],
    ];

    for (const [from, to] of invalidPairs) {
      expect(canTransitionOrderStatus(from, to)).toBe(false);
    }
  });

  it('formats ready status according to fulfillment method', () => {
    expect(formatOrderStatusLabel(ORDER_STATUS.READY, FULFILLMENT_METHODS.CAMPUS_PICKUP)).toBe(
      'Ready for Pickup'
    );
    expect(formatOrderStatusLabel(ORDER_STATUS.READY, FULFILLMENT_METHODS.SELLER_DELIVERY)).toBe(
      'Out for Delivery'
    );
    expect(formatOrderStatusLabel(ORDER_STATUS.READY)).toBe('Ready / Out for Delivery');
  });

  it('formats cancelled status with who cancelled the order when available', () => {
    expect(formatOrderStatusLabel(ORDER_STATUS.CANCELLED)).toBe('Cancelled');
    expect(formatOrderStatusLabel(ORDER_STATUS.CANCELLED, null, null)).toBe('Cancelled');
    expect(
      formatOrderStatusLabel(ORDER_STATUS.CANCELLED, FULFILLMENT_METHODS.CAMPUS_PICKUP, 'seller')
    ).toBe('Cancelled by Seller');
    expect(
      formatOrderStatusLabel(ORDER_STATUS.CANCELLED, FULFILLMENT_METHODS.CAMPUS_PICKUP, 'buyer')
    ).toBe('Cancelled by Buyer');
    expect(
      formatOrderStatusLabel(ORDER_STATUS.CANCELLED, FULFILLMENT_METHODS.CAMPUS_PICKUP, 'admin')
    ).toBe('Cancelled by Admin');
  });

  it('blocks missing orderId, unknown status, and invalid transition before calling RPC', async () => {
    const missingId = await updateOrderStatus('', ORDER_STATUS.CONFIRMED);
    expect(missingId.error?.message).toMatch(/Order ID is required/i);

    const unknownStatus = await updateOrderStatus('ord-1', 'shipped');
    expect(unknownStatus.error?.message).toMatch(/Invalid order status/i);

    const invalidTransition = await updateOrderStatus(
      'ord-1',
      ORDER_STATUS.PENDING,
      ORDER_STATUS.COMPLETED
    );
    expect(invalidTransition.error?.message).toMatch(/Invalid order status transition/i);

    expect(rpcMock).not.toHaveBeenCalled();
  });

  it('calls update_order_status RPC for valid transitions and returns updated order', async () => {
    const updatedOrder = { id: 'ord-1', status: ORDER_STATUS.CONFIRMED };
    rpcMock.mockResolvedValueOnce({ data: updatedOrder, error: null });

    const res = await updateOrderStatus('ord-1', ORDER_STATUS.CONFIRMED, ORDER_STATUS.PENDING);
    expect(res).toEqual({ data: updatedOrder, error: null });
    expect(rpcMock).toHaveBeenCalledWith('update_order_status', {
      p_order_id: 'ord-1',
      p_new_status: ORDER_STATUS.CONFIRMED,
    });
  });

  it('returns normalized error when backend RPC rejects a transition', async () => {
    rpcMock.mockResolvedValueOnce({
      data: null,
      error: { message: 'Invalid order status transition from "completed" to "pending".' },
    });

    const res = await updateOrderStatus('ord-1', ORDER_STATUS.PENDING);
    expect(res.data).toBeNull();
    expect(res.error?.message).toMatch(/Invalid order status transition/i);
  });
});
