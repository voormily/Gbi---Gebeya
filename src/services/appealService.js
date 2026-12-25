/**
 * Ban Appeals & Admin Account Directory Service (`appealService.js`)
 *
 * Handles the one-time ban appeal workflow and the privacy-minimized registered accounts directory.
 * Depends on Supabase migration `017_features_batch.sql` (`ban_appeals` table + RPCs).
 *
 * Exports:
 * - `APPEAL_STATUS` & `formatAppealStatusLabel`: status enum and human-readable labels.
 * - `getMyBanAppeal` / `submitBanAppeal`: banned user reads or submits their single allowed appeal.
 * - `listBanAppeals` / `reviewBanAppeal`: admin lists appeals (enriched with profile info) and updates status
 *   (`approved` automatically reactivates the account on the server).
 * - `listRegisteredAccounts`: admin calls `admin_list_registered_accounts` RPC (falls back to minimal
 *   `profiles` columns if migration 017 is not yet applied).
 */
import { fail, getAuthenticatedUserId, normalizeError, ok, withClient } from './serviceHelpers.js';

export const APPEAL_STATUS = {
  RECEIVED: 'received',
  UNDER_REVIEW: 'under_review',
  APPROVED: 'approved',
  REJECTED: 'rejected',
};

export function formatAppealStatusLabel(status) {
  if (status === APPEAL_STATUS.RECEIVED) return 'Appeal Received';
  if (status === APPEAL_STATUS.UNDER_REVIEW) return 'Under Review';
  if (status === APPEAL_STATUS.APPROVED) return 'Returned (Approved)';
  if (status === APPEAL_STATUS.REJECTED) return 'Appeal Rejected';
  return status || 'Unknown';
}

export async function getMyBanAppeal() {
  return withClient(async (client) => {
    const { userId, error: authError } = await getAuthenticatedUserId(client);
    if (authError) return authError;

    const { data, error } = await client
      .from('ban_appeals')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      if (error.code === '42P01' || /relation .*ban_appeals.* does not exist/i.test(error.message || '')) {
        return ok(null);
      }
      return normalizeError(error, 'Unable to load appeal status.');
    }
    return ok(data ?? null);
  });
}

export async function submitBanAppeal(message) {
  const cleanMessage = String(message || '').trim();
  if (cleanMessage.length < 10) {
    return fail('Please write an appeal message of at least 10 characters.');
  }
  if (cleanMessage.length > 1000) {
    return fail('Appeal message must be 1000 characters or fewer.');
  }

  return withClient(async (client) => {
    const { data, error } = await client.rpc('submit_ban_appeal', {
      p_message: cleanMessage,
    });

    if (error) return normalizeError(error, 'Unable to submit appeal.');
    return ok(data);
  });
}

export async function listBanAppeals() {
  return withClient(async (client) => {
    const { data, error } = await client
      .from('ban_appeals')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) return normalizeError(error, 'Unable to load appeals.');

    const appeals = data ?? [];
    if (appeals.length === 0) return ok([]);

    const userIds = [...new Set(appeals.map((a) => a.user_id).filter(Boolean))];
    const profilesById = new Map();

    if (userIds.length > 0) {
      const { data: profileRows } = await client
        .from('profiles')
        .select('id, full_name, email, profile_image_url, account_status, suspension_reason')
        .in('id', userIds);

      for (const row of profileRows ?? []) profilesById.set(row.id, row);
    }

    return ok(
      appeals.map((appeal) => ({
        ...appeal,
        user: profilesById.get(appeal.user_id) ?? null,
      }))
    );
  });
}

export async function reviewBanAppeal({ appealId, status, adminNote = '' }) {
  if (!appealId) return fail('Appeal ID is required.');
  if (!Object.values(APPEAL_STATUS).includes(status)) {
    return fail(`Invalid appeal status "${status}".`);
  }

  return withClient(async (client) => {
    const { data, error } = await client.rpc('admin_review_ban_appeal', {
      p_appeal_id: appealId,
      p_status: status,
      p_admin_note: adminNote ? String(adminNote).trim() : null,
    });

    if (error) return normalizeError(error, 'Unable to update appeal status.');
    return ok(data);
  });
}

export async function listRegisteredAccounts() {
  return withClient(async (client) => {
    const { data, error } = await client.rpc('admin_list_registered_accounts');

    if (!error) {
      return ok(data ?? []);
    }

    // Graceful fallback if migration 017 RPC is not yet installed (still selects minimal columns only).
    if (
      error.code === 'PGRST202' ||
      /could not find the function.*admin_list_registered_accounts/i.test(error.message || '')
    ) {
      const { data: rows, error: fallbackError } = await client
        .from('profiles')
        .select('id, full_name, email, profile_image_url, role, account_status, created_at')
        .order('created_at', { ascending: false });

      if (fallbackError) return normalizeError(fallbackError, 'Unable to load registered accounts.');
      return ok(rows ?? []);
    }

    return normalizeError(error, 'Unable to load registered accounts.');
  });
}
