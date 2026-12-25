/**
 * Supabase Storage Service (`storageService.js`)
 *
 * Centralizes file validation, optional client-side image resizing/compression, upload, deletion,
 * and signed URL creation across all storage buckets:
 * - `product-images` (public, 2 MB max, JPEG/PNG/WebP)
 * - `profile-avatars` (public, 2 MB max, resized up to 512px)
 * - `category-images` (public, 2 MB max, admin cover photos)
 * - `seller-verification-docs` (private, 10 MB max, PDF/JPG/PNG; accessed via signed URLs)
 *
 * Note: Requires the corresponding storage buckets and RLS policies from migrations `003`, `005`, `013`, and `017`.
 */
import { fail, getAuthenticatedUserId, normalizeError, ok, withClient } from './serviceHelpers.js';

const PRODUCT_BUCKET = 'product-images';
const PROFILE_BUCKET = 'profile-avatars';
const CATEGORY_BUCKET = 'category-images';
const VERIFICATION_DOCS_BUCKET = 'seller-verification-docs';
const MAX_BYTES = 2 * 1024 * 1024;
const MAX_DOC_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_DOC_MIME_TYPES = new Set(['application/pdf', 'image/jpeg', 'image/png']);
const EXTENSION_BY_MIME = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

/**
 * Lightweight client-side image resize/compression before upload.
 * Gracefully returns the original file when canvas APIs are unavailable (e.g. tests).
 */
export async function compressImageFile(file, { maxDimension = 1200, quality = 0.82 } = {}) {
  if (
    !file ||
    !ALLOWED_MIME_TYPES.has(file.type) ||
    typeof document === 'undefined' ||
    typeof createImageBitmap !== 'function'
  ) {
    return file;
  }

  try {
    const bitmap = await createImageBitmap(file);
    const largest = Math.max(bitmap.width, bitmap.height);
    if (largest <= maxDimension && file.size <= 350 * 1024) {
      bitmap.close?.();
      return file;
    }

    const scale = largest > maxDimension ? maxDimension / largest : 1;
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close?.();
      return file;
    }
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close?.();

    const targetType = file.type === 'image/png' ? 'image/webp' : file.type;
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, targetType, quality));
    if (!blob || blob.size >= file.size) {
      return file;
    }

    const ext = EXTENSION_BY_MIME[targetType] || 'jpg';
    const baseName = String(file.name || 'image').replace(/\.[^.]+$/, '');
    return new File([blob], `${baseName}.${ext}`, { type: targetType });
  } catch {
    return file;
  }
}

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

export function extractStoragePathFromUrl(publicUrl, bucket = PROFILE_BUCKET) {
  if (!publicUrl || typeof publicUrl !== 'string') return null;
  const marker = `/storage/v1/object/public/${bucket}/`;
  const idx = publicUrl.indexOf(marker);
  if (idx === -1) return null;
  return decodeURIComponent(publicUrl.slice(idx + marker.length).split('?')[0]);
}

function mapStorageError(error, fallbackMessage) {
  const raw = String(error?.message || '');

  if (import.meta.env?.DEV) {
    console.error('[storage error masked]', error);
  }

  if (/bucket not found/i.test(raw)) {
    return fail('Photo uploads are temporarily unavailable. Please try again later.');
  }
  if (/row-level security|not authorized|permission|unauthorized|forbidden/i.test(raw)) {
    return fail('You do not have permission to update this image.');
  }
  if (/payload too large|exceeded the maximum allowed size|file size/i.test(raw)) {
    return fail('Image file size must be 2 MB or smaller.');
  }
  if (/mime type|invalid.*type/i.test(raw)) {
    return fail('Only JPEG, PNG, and WebP images are allowed.');
  }

  return normalizeError(error, fallbackMessage);
}

async function uploadImageToBucket(bucket, file, folderSegment, failureMessage, maxDimension = 1200) {
  const validationError = validateImageFile(file);
  if (validationError) return fail(validationError);

  const preparedFile = await compressImageFile(file, { maxDimension });

  return withClient(async (client) => {
    const { userId, error: authError } = await getAuthenticatedUserId(client);
    if (authError) return authError;

    const ext = EXTENSION_BY_MIME[preparedFile.type] || 'jpg';
    const uniqueName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const path = folderSegment ? `${userId}/${folderSegment}/${uniqueName}` : `${userId}/${uniqueName}`;

    const { error: uploadError } = await client.storage
      .from(bucket)
      .upload(path, preparedFile, { contentType: preparedFile.type, upsert: false });

    if (uploadError) {
      return mapStorageError(uploadError, failureMessage);
    }

    const { data: urlData } = client.storage.from(bucket).getPublicUrl(path);
    return ok({ path, publicUrl: urlData.publicUrl });
  });
}

async function deleteImageFromBucket(bucket, path, failureMessage) {
  if (!path) return fail('Image path is required.');

  return withClient(async (client) => {
    const { error } = await client.storage.from(bucket).remove([path]);
    if (error) return mapStorageError(error, failureMessage);
    return ok(true);
  });
}

export async function uploadProductImage(file, productId = 'draft') {
  return uploadImageToBucket(PRODUCT_BUCKET, file, productId, 'Failed to upload product image.');
}

export async function deleteProductImage(path) {
  return deleteImageFromBucket(PRODUCT_BUCKET, path, 'Failed to remove product image.');
}

export async function uploadCategoryImage(file, categorySlug = 'cover') {
  const folder = String(categorySlug || 'cover')
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 40) || 'cover';
  return uploadImageToBucket(CATEGORY_BUCKET, file, folder, 'Failed to upload category cover image.');
}

export async function deleteCategoryImage(pathOrUrl) {
  const path = extractStoragePathFromUrl(pathOrUrl, CATEGORY_BUCKET) || pathOrUrl;
  return deleteImageFromBucket(CATEGORY_BUCKET, path, 'Failed to remove category cover image.');
}

export async function uploadProfileImage(file) {
  return uploadImageToBucket(PROFILE_BUCKET, file, 'avatar', 'Failed to upload profile image.', 512);
}

export async function deleteProfileImage(pathOrUrl) {
  const path = extractStoragePathFromUrl(pathOrUrl, PROFILE_BUCKET) || pathOrUrl;
  return deleteImageFromBucket(PROFILE_BUCKET, path, 'Failed to remove profile image.');
}

export async function uploadVerificationDocument(file) {
  if (!file) return fail('Please select a verification document.');
  if (!ALLOWED_DOC_MIME_TYPES.has(file.type)) {
    return fail('Identity document must be a PDF, JPG, or PNG file.');
  }
  if (file.size > MAX_DOC_BYTES) {
    return fail('Identity document must be 10 MB or smaller.');
  }

  return withClient(async (client) => {
    const { userId, error: authError } = await getAuthenticatedUserId(client);
    if (authError) return authError;

    const ext = EXTENSION_BY_MIME[file.type] || 'bin';
    const uniqueName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const path = `${userId}/${uniqueName}`;

    const { error: uploadError } = await client.storage
      .from(VERIFICATION_DOCS_BUCKET)
      .upload(path, file, { contentType: file.type, upsert: false });

    if (uploadError) {
      return mapStorageError(uploadError, 'Failed to upload verification document.');
    }

    return ok({ path });
  });
}

export async function getVerificationDocumentUrl(docPath, expiresInSeconds = 120) {
  const cleanPath = String(docPath || '').trim();
  if (!cleanPath) return fail('Verification document path is required.');

  return withClient(async (client) => {
    const { data, error } = await client.storage
      .from(VERIFICATION_DOCS_BUCKET)
      .createSignedUrl(cleanPath, expiresInSeconds);

    if (error || !data?.signedUrl) {
      return mapStorageError(error, 'Unable to open verification document.');
    }
    return ok(data.signedUrl);
  });
}
