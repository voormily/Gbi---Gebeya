import { canTransitionOrderStatus, ORDER_STATUS } from '../utils/roles.js';
import { normalizeEthiopianPhone, validateEthiopianPhone } from '../utils/validation.js';
import { fail, getAuthenticatedUserId, normalizeError, ok, withClient } from './serviceHelpers.js';

export async function createOrderFromCart({
  fulfillmentMethod,
  meetupLocation,
  contactPhone,
  note = '',
}) {
  if (fulfillmentMethod !== 'campus_pickup' && fulfillmentMethod !== 'seller_delivery') {
    return fail('Please select Campus Pickup or Seller-Arranged Delivery.');
  }
  if (!String(meetupLocation || '').trim() || String(meetupLocation).trim().length < 2) {
    return fail('Meetup or campus location is required.');
  }
  const phoneError = validateEthiopianPhone(contactPhone, { required: true });
  if (phoneError) {
    return fail(phoneError);
  }

  return withClient(async (client) => {
    const { data: orderId, error } = await client.rpc('place_order', {
      p_fulfillment_method: fulfillmentMethod,
      p_meetup_location: String(meetupLocation).trim(),
      p_contact_phone: normalizeEthiopianPhone(contactPhone),
      p_note: note ? String(note).trim() : null,
    });

    if (error) return normalizeError(error, 'Checkout failed.');
    return ok({ orderId });
  });
}

export async function listBuyerOrders() {
  return withClient(async (client) => {
    const { userId, error: authError } = await getAuthenticatedUserId(client);
    if (authError) return authError;

    const { data, error } = await client
      .from('orders')
      .select(
        `
        *,
        items:order_items(
          id,
          product_id,
          seller_id,
          product_title_snapshot,
          unit_price_at_purchase,
          quantity
        )
      `
      )
      .eq('buyer_id', userId)
      .order('created_at', { ascending: false });

    if (error) return normalizeError(error, 'Unable to load order history.');
    return ok(data ?? []);
  });
}

export async function getBuyerOrderById(orderId) {
  if (!orderId) return fail('Order ID is required.');

  return withClient(async (client) => {
    const { userId, error: authError } = await getAuthenticatedUserId(client);
    if (authError) return authError;

    const { data, error } = await client
      .from('orders')
      .select(
        `
        *,
        items:order_items(
          id,
          product_id,
          seller_id,
          product_title_snapshot,
          unit_price_at_purchase,
          quantity
        )
      `
      )
      .eq('id', orderId)
      .eq('buyer_id', userId)
      .maybeSingle();

    if (error) return normalizeError(error, 'Unable to load order details.');
    if (!data) return fail('Order not found.');
    return ok(data);
  });
}

export async function cancelPendingOrder(orderId) {
  if (!orderId) return fail('Order ID is required.');

  return withClient(async (client) => {
    const { data, error } = await client.rpc('cancel_pending_order', {
      p_order_id: orderId,
    });

    if (error) return normalizeError(error, 'Unable to cancel order.');
    return ok(data);
  });
}

export async function listSellerOrderItems() {
  return withClient(async (client) => {
    const { data, error } = await client.rpc('get_seller_order_items');
    if (error) return normalizeError(error, 'Unable to load seller orders.');
    return ok(data ?? []);
  });
}

const VALID_ORDER_STATUSES = new Set(Object.values(ORDER_STATUS));

export async function updateOrderStatus(orderId, nextStatus, currentStatus = null) {
  if (!orderId) return fail('Order ID is required.');
  if (!VALID_ORDER_STATUSES.has(nextStatus)) {
    return fail(`Invalid order status "${nextStatus}".`);
  }
  if (currentStatus !== null && !canTransitionOrderStatus(currentStatus, nextStatus)) {
    return fail(`Invalid order status transition from "${currentStatus}" to "${nextStatus}".`);
  }

  return withClient(async (client) => {
    const { data, error } = await client.rpc('update_order_status', {
      p_order_id: orderId,
      p_new_status: nextStatus,
    });

    if (error) return normalizeError(error, 'Unable to update order status.');
    return ok(data);
  });
}
