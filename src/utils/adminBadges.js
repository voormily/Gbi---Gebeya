/**
 * Admin Unviewed Process Badge Tracker (`adminBadges.js`)
 *
 * Tracks which actionable admin records (pending seller applications, pending orders,
 * and received ban appeals) an administrator has already opened/viewed in `localStorage`.
 *
 * Exports:
 * - `ADMIN_BADGE_EVENT`: window event dispatched when seen state changes (mirrors `gbi-cart-updated`).
 * - `countUnseenItems(userId, section, ids)`: returns how many IDs have not been viewed yet.
 * - `markItemsSeen(userId, section, ids)`: marks IDs as viewed (capped at 500 recent IDs) and notifies listeners.
 */

export const ADMIN_BADGE_EVENT = 'gbi-admin-badges-updated';
const MAX_STORED_IDS = 500;

function storageKey(userId, section) {
  const safeUser = String(userId || 'default').trim() || 'default';
  return `gbi_admin_seen_${safeUser}_${section}`;
}

function readSeenIds(userId, section) {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(storageKey(userId, section));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function countUnseenItems(userId, section, ids = []) {
  if (!Array.isArray(ids) || ids.length === 0) return 0;
  const seen = new Set(readSeenIds(userId, section));
  let unseen = 0;
  for (const id of ids) {
    if (id && !seen.has(id)) unseen += 1;
  }
  return unseen;
}

export function markItemsSeen(userId, section, ids = []) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  const cleanIds = ids.filter(Boolean);
  if (cleanIds.length === 0) return;

  const existing = readSeenIds(userId, section);
  const existingSet = new Set(existing);
  let changed = false;
  const next = [...existing];

  for (const id of cleanIds) {
    if (!existingSet.has(id)) {
      existingSet.add(id);
      next.push(id);
      changed = true;
    }
  }

  if (!changed) return;

  const trimmed = next.length > MAX_STORED_IDS ? next.slice(next.length - MAX_STORED_IDS) : next;
  try {
    window.localStorage.setItem(storageKey(userId, section), JSON.stringify(trimmed));
  } catch {
    return;
  }

  window.dispatchEvent(new Event(ADMIN_BADGE_EVENT));
}
