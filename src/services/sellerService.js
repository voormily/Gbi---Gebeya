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
    let query = client
      .from('seller_profiles')
      .select(
        `
        *,
        applicant:profiles!seller_profiles_user_id_fkey(id, full_name, email, phone, campus_location, seller_status)
      `
      )
      .order('created_at', { ascending: false });

    if (status) query = query.eq('approval_status', status);

    const { data, error } = await query;
    if (error) return normalizeError(error, 'Unable to list seller applications.');
    return ok(data ?? []);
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
