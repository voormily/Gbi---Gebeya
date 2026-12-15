import { fail, getAuthenticatedUserId, normalizeError, ok, withClient } from './serviceHelpers.js';

const BUCKET = 'product-images';
const MAX_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const EXTENSION_BY_MIME = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export function validateImageFile(file) {
  if (!file) return 'Please select an image file.';
  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    return 'Only JPEG, PNG, and WebP images are allowed.';
  }
  if (file.size > MAX_BYTES) {
    return 'Image file size must be 2 MB or smaller.';
  }
  return null;
}

export async function uploadProductImage(file, productId = 'draft') {
  const validationError = validateImageFile(file);
  if (validationError) return fail(validationError);

  return withClient(async (client) => {
    const { userId, error: authError } = await getAuthenticatedUserId(client);
    if (authError) return authError;

    const ext = EXTENSION_BY_MIME[file.type] || 'jpg';
    const uniqueName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const path = `${userId}/${productId}/${uniqueName}`;

    const { error: uploadError } = await client.storage
      .from(BUCKET)
      .upload(path, file, { contentType: file.type, upsert: false });

    if (uploadError) return normalizeError(uploadError, 'Failed to upload product image.');

    const { data: urlData } = client.storage.from(BUCKET).getPublicUrl(path);
    return ok({ path, publicUrl: urlData.publicUrl });
  });
}

export async function deleteProductImage(path) {
  if (!path) return fail('Image path is required.');

  return withClient(async (client) => {
    const { error } = await client.storage.from(BUCKET).remove([path]);
    if (error) return normalizeError(error, 'Failed to remove product image.');
    return ok(true);
  });
}
