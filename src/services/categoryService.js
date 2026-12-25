/**
 * Categories Service (`categoryService.js`)
 *
 * Provides read access for storefront category filters/accordions and admin CRUD operations
 * against `public.categories` (enforced by RLS).
 *
 * Exports:
 * - `listCategories({ includeInactive, topLevelOnly })`: lists active (or all) categories ordered by name.
 * - `createCategory` / `updateCategory` / `deleteCategory`: admin management helpers that validate
 *   name/slug length, normalize slugs via `toSlug`, and support cover `image_url` and `is_active`.
 */
import { fail, normalizeError, ok, toSlug, withClient } from './serviceHelpers.js';

export async function listCategories({ includeInactive = false, topLevelOnly = false } = {}) {
  return withClient(async (client) => {
    let query = client.from('categories').select('*').order('name', { ascending: true });
    if (!includeInactive) {
      query = query.eq('is_active', true);
    }
    if (topLevelOnly) {
      query = query.is('parent_id', null);
    }

    const { data, error } = await query;
    if (error) return normalizeError(error, 'Unable to load categories.');
    return ok(data ?? []);
  });
}

export async function createCategory({ name, slug, description = '', imageUrl = '' }) {
  const cleanName = String(name || '').trim();
  const cleanSlug = toSlug(slug || cleanName);
  const cleanImageUrl = String(imageUrl || '').trim();

  if (cleanName.length < 2) return fail('Category name must be at least 2 characters.');
  if (cleanSlug.length < 2) return fail('Category slug must be at least 2 characters.');

  return withClient(async (client) => {
    const { data, error } = await client
      .from('categories')
      .insert({
        name: cleanName,
        slug: cleanSlug,
        description: description ? String(description).trim() : null,
        image_url: cleanImageUrl || null,
        is_active: true,
      })
      .select('*')
      .single();

    if (error) return normalizeError(error, 'Unable to create category.');
    return ok(data);
  });
}

export async function updateCategory(id, updates = {}) {
  if (!id) return fail('Category ID is required.');

  const payload = {};
  if (updates.name !== undefined) {
    const cleanName = String(updates.name).trim();
    if (cleanName.length < 2) return fail('Category name must be at least 2 characters.');
    payload.name = cleanName;
  }
  if (updates.slug !== undefined) {
    const cleanSlug = toSlug(updates.slug);
    if (cleanSlug.length < 2) return fail('Category slug must be at least 2 characters.');
    payload.slug = cleanSlug;
  }
  if (updates.description !== undefined) {
    payload.description = updates.description ? String(updates.description).trim() : null;
  }
  if (updates.image_url !== undefined) {
    const cleanImg = String(updates.image_url || '').trim();
    payload.image_url = cleanImg || null;
  }
  if (updates.is_active !== undefined) {
    payload.is_active = Boolean(updates.is_active);
  }

  return withClient(async (client) => {
    const { data, error } = await client
      .from('categories')
      .update(payload)
      .eq('id', id)
      .select('*')
      .single();

    if (error) return normalizeError(error, 'Unable to update category.');
    return ok(data);
  });
}

export async function deleteCategory(id) {
  if (!id) return fail('Category ID is required.');

  return withClient(async (client) => {
    const { error } = await client.from('categories').delete().eq('id', id);
    if (error) return normalizeError(error, 'Unable to delete category.');
    return ok(true);
  });
}
