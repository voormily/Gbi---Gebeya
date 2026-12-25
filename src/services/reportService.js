/**
 * Seller & Listing Reports Service (`reportService.js`)
 *
 * Powers the buyer-to-admin reporting flow for inappropriate listings or sellers.
 * Depends on Supabase migration `018_seller_reports.sql` (`seller_reports` table + RPCs).
 *
 * Exports:
 * - `REPORT_STATUS` & `REPORT_REASONS`: canonical status enum and preset report reasons.
 * - `formatReportStatusLabel` / `formatReportActionLabel`: human-readable badges.
 * - `submitSellerReport`: calls `submit_seller_report` RPC (seller_id is derived server-side).
 * - `listSellerReports`: admin query enriched with reporter, seller, store, and listing details.
 * - `reviewSellerReport`: calls `admin_review_seller_report` RPC (`under_review`, `dismiss`,
 *   `hide_listing`, or `ban_seller`).
 */
import { fail, normalizeError, ok, withClient } from './serviceHelpers.js';

export const REPORT_STATUS = {
  OPEN: 'open',
  UNDER_REVIEW: 'under_review',
  DISMISSED: 'dismissed',
  ACTION_TAKEN: 'action_taken',
};

export const REPORT_ACTION = {
  UNDER_REVIEW: 'under_review',
  DISMISS: 'dismiss',
  HIDE_LISTING: 'hide_listing',
  BAN_SELLER: 'ban_seller',
};

export const REPORT_REASONS = [
  'Inappropriate or offensive content',
  'Scam or fraudulent listing',
  'Prohibited or unsafe item',
  'Misleading price or description',
  'Fake or stolen product photos',
];

export function formatReportStatusLabel(status) {
  if (status === REPORT_STATUS.OPEN) return 'Open';
  if (status === REPORT_STATUS.UNDER_REVIEW) return 'Under Review';
  if (status === REPORT_STATUS.DISMISSED) return 'Dismissed';
  if (status === REPORT_STATUS.ACTION_TAKEN) return 'Action Taken';
  return status || 'Unknown';
}

export function formatReportActionLabel(actionTaken) {
  if (actionTaken === 'listing_hidden') return 'Listing Hidden';
  if (actionTaken === 'seller_banned') return 'Seller Banned';
  return '';
}

export async function submitSellerReport({ productId, reason = '', reasons = null, details = '' }) {
  if (!productId) return fail('Product ID is required.');
  const normalizedReason = Array.isArray(reasons)
    ? [...new Set(reasons.map((item) => String(item || '').trim()).filter(Boolean))].join(', ')
    : String(reason || '').trim();
  if (normalizedReason.length < 3) {
    return fail('Please select at least one report reason.');
  }
  const cleanDetails = String(details || '').trim();
  if (cleanDetails.length > 1000) {
    return fail('Report details must be 1000 characters or fewer.');
  }

  return withClient(async (client) => {
    const { data, error } = await client.rpc('submit_seller_report', {
      p_product_id: productId,
      p_reason: normalizedReason,
      p_details: cleanDetails || null,
    });

    if (error) return normalizeError(error, 'Unable to submit report right now.');
    return ok(data);
  });
}

export async function listSellerReports() {
  return withClient(async (client) => {
    const { data, error } = await client
      .from('seller_reports')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      if (
        error.code === '42P01' ||
        /relation .*seller_reports.* does not exist/i.test(error.message || '')
      ) {
        return ok([]);
      }
      return normalizeError(error, 'Unable to load listing reports.');
    }

    const reports = data ?? [];
    if (reports.length === 0) return ok([]);

    const profileIds = [
      ...new Set(reports.flatMap((r) => [r.reporter_id, r.seller_id]).filter(Boolean)),
    ];
    const productIds = [...new Set(reports.map((r) => r.product_id).filter(Boolean))];

    const profilesById = new Map();
    const sellersById = new Map();
    const productsById = new Map();

    const tasks = [];
    if (profileIds.length > 0) {
      tasks.push(
        client
          .from('profiles')
          .select('id, full_name, email, role, account_status, suspension_reason')
          .in('id', profileIds)
          .then(({ data: rows }) => {
            for (const row of rows ?? []) profilesById.set(row.id, row);
          })
      );
      tasks.push(
        client
          .from('seller_public')
          .select('id, store_name, campus_location')
          .in('id', profileIds)
          .then(({ data: rows }) => {
            for (const row of rows ?? []) sellersById.set(row.id, row);
          })
      );
    }
    if (productIds.length > 0) {
      tasks.push(
        client
          .from('products')
          .select('id, title, price, status, image_url')
          .in('id', productIds)
          .then(({ data: rows }) => {
            for (const row of rows ?? []) productsById.set(row.id, row);
          })
      );
    }

    await Promise.all(tasks);

    return ok(
      reports.map((report) => ({
        ...report,
        reporter: profilesById.get(report.reporter_id) ?? null,
        seller: profilesById.get(report.seller_id) ?? null,
        seller_store: sellersById.get(report.seller_id) ?? null,
        product: productsById.get(report.product_id) ?? null,
      }))
    );
  });
}

export async function reviewSellerReport({ reportId, action, adminNote = '' }) {
  if (!reportId) return fail('Report ID is required.');
  if (!Object.values(REPORT_ACTION).includes(action)) {
    return fail(`Invalid review action "${action}".`);
  }

  return withClient(async (client) => {
    const { data, error } = await client.rpc('admin_review_seller_report', {
      p_report_id: reportId,
      p_action: action,
      p_admin_note: adminNote ? String(adminNote).trim() : null,
    });

    if (error) return normalizeError(error, 'Unable to update report.');
    return ok(data);
  });
}
