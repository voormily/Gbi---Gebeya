/**
 * Orders Service (`orderService.js`)
 *
 * Covers checkout, buyer order history, seller fulfillment, and admin order oversight.
 * State transitions are validated client-side with `canTransitionOrderStatus` and enforced
 * server-side inside PostgreSQL RPCs (`place_order`, `cancel_pending_order`, `update_order_status`).
 *
 * Exports:
 * - `createOrderFromCart`: calls `place_order` RPC after validating fulfillment method, location, and phone.
 * - `listBuyerOrders` / `getBuyerOrderById` / `cancelPendingOrder`: buyer order views and cancellation.
 * - `listAllOrders`: admin query enriched with buyer profiles and seller store info from `seller_public`.
 * - `listSellerOrderItems` & `getSellerOrderSellerCounts`: seller incoming items and shared multi-seller counts
 *   (gracefully returns `{}` if migration 015 isn't applied yet).
 * - `updateOrderStatus`: updates order state with optional `cancellationReason` (falls back gracefully if
 *   migration 017 hasn't been applied yet).
 */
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

export async function listAllOrders({ status = null } = {}) {
  if (status !== null && status !== '' && status !== 'all' && !VALID_ORDER_STATUSES.has(status)) {
    return fail(`Invalid order status filter "${status}".`);
  }

  return withClient(async (client) => {
    let query = client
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
      .order('created_at', { ascending: false });

    if (status && status !== 'all') {
      query = query.eq('status', status);
    }

    const { data, error } = await query;
    if (error) return normalizeError(error, 'Unable to load marketplace orders.');

    const orders = data ?? [];
    if (orders.length === 0) return ok([]);

    const profileIds = [
      ...new Set(
        orders
          .flatMap((order) => [
            order.buyer_id,
            ...(order.items ?? []).map((item) => item.seller_id),
          ])
          .filter(Boolean)
      ),
    ];

    const profilesById = new Map();
    const sellersById = new Map();

    if (profileIds.length > 0) {
      const [{ data: profileRows }, { data: sellerRows }] = await Promise.all([
        client
          .from('profiles')
          .select('id, full_name, email, phone, campus_location, account_status')
          .in('id', profileIds),
        client
          .from('seller_public')
          .select('id, store_name, full_name, campus_location')
          .in('id', profileIds),
      ]);

      for (const row of profileRows ?? []) profilesById.set(row.id, row);
      for (const row of sellerRows ?? []) sellersById.set(row.id, row);
    }

    const enriched = orders.map((order) => ({
      ...order,
      buyer: profilesById.get(order.buyer_id) ?? null,
      items: (order.items ?? []).map((item) => {
        const store = sellersById.get(item.seller_id);
        const sellerProfile = profilesById.get(item.seller_id);
        return {
          ...item,
          seller: store
            ? {
                id: item.seller_id,
                store_name: store.store_name,
                full_name: store.full_name || sellerProfile?.full_name || null,
                email: sellerProfile?.email || null,
                campus_location: store.campus_location || sellerProfile?.campus_location || null,
              }
            : sellerProfile
              ? {
                  id: item.seller_id,
                  store_name: null,
                  full_name: sellerProfile.full_name || null,
                  email: sellerProfile.email || null,
                  campus_location: sellerProfile.campus_location || null,
                }
              : null,
        };
      }),
    }));

    return ok(enriched);
  });
}

export async function listSellerOrderItems() {
  return withClient(async (client) => {
    const { data, error } = await client.rpc('get_seller_order_items');
    if (error) return normalizeError(error, 'Unable to load seller orders.');
    return ok(data ?? []);
  });
}

export async function getSellerOrderSellerCounts() {
  return withClient(async (client) => {
    const { data, error } = await client.rpc('get_seller_order_seller_counts');
    if (error) {
      // Graceful fallback if migration 015 has not yet been applied
      if (
        error.code === 'PGRST202' ||
        /could not find the function.*get_seller_order_seller_counts/i.test(error.message || '')
      ) {
        return ok({});
      }
      return normalizeError(error, 'Unable to verify shared orders.');
    }
    const map = {};
    for (const row of data ?? []) {
      map[row.order_id] = Number(row.seller_count ?? 1);
    }
    return ok(map);
  });
}

const VALID_ORDER_STATUSES = new Set(Object.values(ORDER_STATUS));

export async function updateOrderStatus(
  orderId,
  nextStatus,
  currentStatus = null,
  cancellationReason = ''
) {
  if (!orderId) return fail('Order ID is required.');
  if (!VALID_ORDER_STATUSES.has(nextStatus)) {
    return fail(`Invalid order status "${nextStatus}".`);
  }
  if (currentStatus !== null && !canTransitionOrderStatus(currentStatus, nextStatus)) {
    return fail(`Invalid order status transition from "${currentStatus}" to "${nextStatus}".`);
  }

  const cleanReason = String(cancellationReason || '').trim();

  return withClient(async (client) => {
    const params = {
      p_order_id: orderId,
      p_new_status: nextStatus,
    };
    if (nextStatus === ORDER_STATUS.CANCELLED && cleanReason) {
      params.p_cancellation_reason = cleanReason;
    }

    let { data, error } = await client.rpc('update_order_status', params);

    // Graceful fallback if migration 017 (p_cancellation_reason param) has not yet been applied.
    if (
      error &&
      params.p_cancellation_reason &&
      (error.code === 'PGRST202' || /could not find the function.*update_order_status/i.test(error.message || ''))
    ) {
      ({ data, error } = await client.rpc('update_order_status', {
        p_order_id: orderId,
        p_new_status: nextStatus,
      }));
    }

    if (error) return normalizeError(error, 'Unable to update order status.');
    return ok(data);
  });
}
