/**
 * Role, Status, Order Lifecycle & Formatting Helpers (`roles.js`)
 *
 * Single source of truth for domain constants and UI formatting helpers shared across the app:
 * - Enums: `ROLES`, `SELLER_STATUS`, `ORDER_STATUS`, `FULFILLMENT_METHODS`.
 * - Order state machine: `ORDER_STATUS_TRANSITIONS`, `getAllowedNextOrderStatuses`, `canTransitionOrderStatus`.
 * - Formatting: `formatOrderStatusLabel` (supports fulfillment method and cancellation actor),
 *   `formatPrice` (ETB currency), `formatFulfillmentLabel`, and `getUserInitials`.
 */
export const ROLES = {
  BUYER: 'buyer',
  SELLER: 'seller',
  ADMIN: 'admin',
};

export const SELLER_STATUS = {
  NONE: 'none',
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
};

export const ORDER_STATUS = {
  PENDING: 'pending',
  CONFIRMED: 'confirmed',
  READY: 'ready',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
};

export const ORDER_STATUS_TRANSITIONS = {
  [ORDER_STATUS.PENDING]: [ORDER_STATUS.CONFIRMED, ORDER_STATUS.CANCELLED],
  [ORDER_STATUS.CONFIRMED]: [ORDER_STATUS.READY],
  [ORDER_STATUS.READY]: [ORDER_STATUS.COMPLETED],
  [ORDER_STATUS.COMPLETED]: [],
  [ORDER_STATUS.CANCELLED]: [],
};

export function getAllowedNextOrderStatuses(currentStatus) {
  return ORDER_STATUS_TRANSITIONS[currentStatus] ?? [];
}

export function canTransitionOrderStatus(fromStatus, toStatus) {
  if (!fromStatus || !toStatus || fromStatus === toStatus) return false;
  return getAllowedNextOrderStatuses(fromStatus).includes(toStatus);
}

export function formatOrderStatusLabel(status, fulfillmentMethod = null, cancelledByRole = null) {
  if (status === ORDER_STATUS.PENDING) return 'Pending';
  if (status === ORDER_STATUS.CONFIRMED) return 'Confirmed';
  if (status === ORDER_STATUS.READY) {
    if (fulfillmentMethod === FULFILLMENT_METHODS.CAMPUS_PICKUP) return 'Ready for Pickup';
    if (fulfillmentMethod === FULFILLMENT_METHODS.SELLER_DELIVERY) return 'Out for Delivery';
    return 'Ready / Out for Delivery';
  }
  if (status === ORDER_STATUS.COMPLETED) return 'Completed';
  if (status === ORDER_STATUS.CANCELLED) {
    if (cancelledByRole === ROLES.SELLER) return 'Cancelled by Seller';
    if (cancelledByRole === ROLES.BUYER) return 'Cancelled by Buyer';
    if (cancelledByRole === ROLES.ADMIN) return 'Cancelled by Admin';
    return 'Cancelled';
  }
  return status || 'Unknown';
}

export const FULFILLMENT_METHODS = {
  CAMPUS_PICKUP: 'campus_pickup',
  SELLER_DELIVERY: 'seller_delivery',
};

export function formatPrice(amount) {
  const num = Number(amount ?? 0);
  return `ETB ${num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatFulfillmentLabel(method) {
  if (method === FULFILLMENT_METHODS.CAMPUS_PICKUP) return 'Campus Pickup';
  if (method === FULFILLMENT_METHODS.SELLER_DELIVERY) return 'Seller-Arranged Delivery';
  return method || 'Not specified';
}

export function getUserInitials(fullName, email = '') {
  const cleanName = String(fullName || '').trim();
  if (cleanName) {
    const parts = cleanName.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    }
    return cleanName.slice(0, 2).toUpperCase();
  }
  const cleanEmail = String(email || '').trim();
  return cleanEmail ? cleanEmail[0].toUpperCase() : 'U';
}
