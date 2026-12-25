/**
 * Seller Applications & Admin Moderation Service (`sellerService.js`)
 *
 * Connects merchant onboarding (`/sell`) and admin seller/account management screens to Supabase RPCs.
 *
 * Exports:
 * - `submitSellerApplication`: calls `apply_for_seller` RPC (9-arg extended form from migrations 013/015,
 *   with a `PGRST202` fallback to the legacy 4-arg signature).
 * - `getMySellerApplication` / `updateSellerStoreProfile`: applicant status and approved seller store edits.
 * - `listSellerApplications`: admin list joined with applicant profiles (falls back if migration 014 columns are missing).
 * - `getSellerActivitySummary`: calls `get_seller_activity_summary` RPC (with RLS fallback aggregation).
 * - `setUserAccountStatus`: calls `admin_set_account_status` RPC to ban (`reason` required) or unban/reactivate accounts.
 * - `reviewSellerApplication` & `getAdminDashboardMetrics`: approve/reject seller applications and fetch admin KPIs.
 */
import { normalizeEthiopianPhone, validateEthiopianPhone } from '../utils/validation.js';
import { fail, getAuthenticatedUserId, normalizeError, ok, withClient } from './serviceHelpers.js';

export async function submitSellerApplication({
  storeName,
  campusPickupLocation,
  bio = '',
  deliveryAvailable = false,
  businessType = '',
  primaryCategory = '',
  contactEmail = '',
  contactPhone = '',
  verificationDocPath = '',
}) {
  if (!String(storeName || '').trim() || String(storeName).trim().length < 2) {
    return fail('Store name must be at least 2 characters.');
  }
  if (!String(campusPickupLocation || '').trim() || String(campusPickupLocation).trim().length < 2) {
    return fail('Campus pickup location is required.');
  }
  if (String(contactPhone || '').trim()) {
    const phoneErr = validateEthiopianPhone(contactPhone, { required: false });
    if (phoneErr) return fail(phoneErr);
  }

  return withClient(async (client) => {
    const baseParams = {
      p_store_name: String(storeName).trim(),
      p_campus_pickup_location: String(campusPickupLocation).trim(),
      p_bio: bio ? String(bio).trim() : null,
      p_delivery_available: Boolean(deliveryAvailable),
    };

    const extendedParams = {
      ...baseParams,
      p_business_type: businessType ? String(businessType).trim() : null,
      p_primary_category: primaryCategory ? String(primaryCategory).trim() : null,
      p_contact_email: contactEmail ? String(contactEmail).trim() : null,
      p_contact_phone: contactPhone ? normalizeEthiopianPhone(contactPhone) : null,
      p_verification_doc_path: verificationDocPath ? String(verificationDocPath).trim() : null,
    };

    let { data, error } = await client.rpc('apply_for_seller', extendedParams);

    // Graceful fallback if migration 013 has not yet been applied in Supabase.
    if (
      error &&
      (error.code === 'PGRST202' || /could not find the function.*apply_for_seller/i.test(error.message || ''))
    ) {
      ({ data, error } = await client.rpc('apply_for_seller', baseParams));
    }

    if (error) return normalizeError(error, 'Unable to submit seller application.');
    return ok(data);
  });
}

export async function getMySellerApplication() {
  return withClient(async (client) => {
    const { userId, error: authError } = await getAuthenticatedUserId(client);
    if (authError) return authError;

    const { data, error } = await client
      .from('seller_profiles')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) return normalizeError(error, 'Unable to load seller application.');
    return ok(data);
  });
}

export async function updateSellerStoreProfile({
  storeName,
  campusPickupLocation,
  bio = '',
  deliveryAvailable = false,
}) {
  if (!String(storeName || '').trim() || String(storeName).trim().length < 2) {
    return fail('Store name must be at least 2 characters.');
  }
  if (!String(campusPickupLocation || '').trim() || String(campusPickupLocation).trim().length < 2) {
    return fail('Campus pickup location is required.');
  }

  return withClient(async (client) => {
    const { userId, error: authError } = await getAuthenticatedUserId(client);
    if (authError) return authError;

    const { data, error } = await client
      .from('seller_profiles')
      .update({
        store_name: String(storeName).trim(),
        campus_pickup_location: String(campusPickupLocation).trim(),
        bio: bio ? String(bio).trim() : null,
        delivery_available: Boolean(deliveryAvailable),
      })
      .eq('user_id', userId)
      .select('*')
      .single();

    if (error) return normalizeError(error, 'Unable to update store profile.');
    return ok(data);
  });
}

export async function listSellerApplications({ status = null } = {}) {
  return withClient(async (client) => {
    const buildQuery = (selectCols) => {
      let query = client
        .from('seller_profiles')
        .select(selectCols)
        .order('created_at', { ascending: false });
      if (status) query = query.eq('approval_status', status);
      return query;
    };

    const fullSelect = `
      *,
      applicant:profiles!seller_profiles_user_id_fkey(id, full_name, email, phone, campus_location, role, seller_status, account_status, suspension_reason, suspended_at)
    `;
    const baseSelect = `
      *,
      applicant:profiles!seller_profiles_user_id_fkey(id, full_name, email, phone, campus_location, role, seller_status, account_status)
    `;

    let { data, error } = await buildQuery(fullSelect);

    // Graceful fallback if migration 014 has not yet been applied in Supabase.
    if (error && (error.code === '42703' || /suspension_reason|suspended_at/i.test(error.message || ''))) {
      ({ data, error } = await buildQuery(baseSelect));
    }

    if (error) return normalizeError(error, 'Unable to list seller applications.');
    return ok(data ?? []);
  });
}

export async function getSellerActivitySummary() {
  return withClient(async (client) => {
    const { data, error } = await client.rpc('get_seller_activity_summary');

    if (!error) {
      const bySellerId = {};
      for (const row of data ?? []) {
        bySellerId[row.seller_id] = {
          total_products: Number(row.total_products ?? 0),
          active_products: Number(row.active_products ?? 0),
          distinct_orders: Number(row.distinct_orders ?? 0),
          pending_orders: Number(row.pending_orders ?? 0),
          completed_orders: Number(row.completed_orders ?? 0),
          cancelled_orders: Number(row.cancelled_orders ?? 0),
          gross_revenue: Number(row.gross_revenue ?? 0),
        };
      }
      return ok(bySellerId);
    }

    // Fallback via existing admin RLS policies if migration 014 RPC is not yet installed.
    if (
      error.code === 'PGRST202' ||
      /could not find the function.*get_seller_activity_summary/i.test(error.message || '')
    ) {
      const [{ data: products, error: prodErr }, { data: orderItems, error: oiErr }, { data: orders, error: ordErr }] =
        await Promise.all([
          client.from('products').select('seller_id, status'),
          client.from('order_items').select('seller_id, order_id, unit_price_at_purchase, quantity'),
          client.from('orders').select('id, status'),
        ]);

      if (prodErr || oiErr || ordErr) {
        return normalizeError(prodErr || oiErr || ordErr, 'Unable to load seller activity.');
      }

      const orderStatusById = new Map((orders ?? []).map((o) => [o.id, o.status]));
      const bySellerId = {};
      const ensure = (sid) => {
        if (!bySellerId[sid]) {
          bySellerId[sid] = {
            total_products: 0,
            active_products: 0,
            distinct_orders: 0,
            pending_orders: 0,
            completed_orders: 0,
            cancelled_orders: 0,
            gross_revenue: 0,
          };
        }
        return bySellerId[sid];
      };

      for (const p of products ?? []) {
        if (!p.seller_id) continue;
        const entry = ensure(p.seller_id);
        entry.total_products += 1;
        if (p.status === 'active') entry.active_products += 1;
      }

      const seenOrdersBySeller = new Map();
      for (const item of orderItems ?? []) {
        if (!item.seller_id) continue;
        const entry = ensure(item.seller_id);
        const st = orderStatusById.get(item.order_id);
        if (st !== 'cancelled') {
          entry.gross_revenue += Number(item.unit_price_at_purchase ?? 0) * Number(item.quantity ?? 0);
        }
        if (!seenOrdersBySeller.has(item.seller_id)) {
          seenOrdersBySeller.set(item.seller_id, new Set());
        }
        const seen = seenOrdersBySeller.get(item.seller_id);
        if (!seen.has(item.order_id)) {
          seen.add(item.order_id);
          entry.distinct_orders += 1;
          if (st === 'pending') entry.pending_orders += 1;
          else if (st === 'completed') entry.completed_orders += 1;
          else if (st === 'cancelled') entry.cancelled_orders += 1;
        }
      }

      return ok(bySellerId);
    }

    return normalizeError(error, 'Unable to load seller activity.');
  });
}

export async function setUserAccountStatus({ userId, status, reason = '' }) {
  if (!userId) return fail('Target user ID is required.');
  if (status !== 'active' && status !== 'suspended') {
    return fail('Account status must be "active" or "suspended".');
  }
  const cleanReason = String(reason || '').trim();
  if (status === 'suspended' && cleanReason.length < 3) {
    return fail('Please provide a ban/suspension reason (at least 3 characters).');
  }

  return withClient(async (client) => {
    const { data, error } = await client.rpc('admin_set_account_status', {
      p_user_id: userId,
      p_status: status,
      p_reason: status === 'suspended' ? cleanReason : null,
    });

    if (error) return normalizeError(error, 'Unable to update account status.');
    return ok(data);
  });
}

export async function reviewSellerApplication(userId, { approve, rejectionReason = '' }) {
  if (!userId) return fail('Applicant user ID is required.');
  if (typeof approve !== 'boolean') return fail('Approval decision must be boolean.');

  return withClient(async (client) => {
    const { data, error } = await client.rpc('review_seller', {
      p_user_id: userId,
      p_approve: approve,
      p_rejection_reason: rejectionReason ? String(rejectionReason).trim() : null,
    });

    if (error) return normalizeError(error, 'Unable to review seller application.');
    return ok(data);
  });
}

export async function getAdminDashboardMetrics() {
  return withClient(async (client) => {
    const { data, error } = await client.rpc('get_admin_dashboard_metrics');
    if (error) return normalizeError(error, 'Unable to load admin dashboard metrics.');
    const row = Array.isArray(data) ? data[0] : data;
    return ok(
      row ?? {
        total_users: 0,
        pending_sellers: 0,
        approved_sellers: 0,
        active_products: 0,
        active_categories: 0,
        total_orders: 0,
        recent_orders_7d: 0,
      }
    );
  });
}
