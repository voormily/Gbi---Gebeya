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
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
};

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
