/**
 * Products Service (`productService.js`)
 *
 * Handles public catalog queries, product detail lookups, and approved-seller CRUD operations.
 * Seller metadata is attached from the privacy-safe `seller_public` view (never raw `seller_profiles`).
 *
 * Exports:
 * - `sanitizeSearchTerm`: strips PostgREST filter/wildcard characters before `.or(...ilike...)` queries.
 * - `listPublicProductsPage` / `listPublicProducts`: filtered, sorted, paginated public listings
 *   (supports `categoryId`, `categoryIds`, price range, `inStockOnly`, `search`, `limit`, `offset`).
 * - `getProductById`: fetches a single product with category and public seller store details.
 * - `listSellerProducts`, `createProduct`, `updateProduct`, `updateProductStatus`, `updateInventory`,
 *   `deleteProduct`: seller studio management (handles FK error `23503` when a product has past orders).
 */
import { fail, getAuthenticatedUserId, normalizeError, ok, withClient } from './serviceHelpers.js';

const PUBLIC_PRODUCT_SELECT = `
  id,
  seller_id,
  category_id,
  title,
  description,
  price,
  stock_quantity,
  image_url,
  is_featured,
  campus_pickup_available,
  seller_delivery_available,
  status,
  created_at,
  updated_at,
  category:categories(id, name, slug)
`;

/**
 * Strips characters that could break PostgREST `.or(...)` filter grammar
 * or act as unintended wildcards in `ilike` searches.
 */
export function sanitizeSearchTerm(value) {
  return String(value ?? '')
    .replace(/[,()\\*"'%_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function validateProductFields(input, { partial = false } = {}) {
  if (!partial || input.title !== undefined) {
    const cleanTitle = String(input.title || '').trim();
    if (cleanTitle.length < 2) return 'Product title must be at least 2 characters.';
  }
  if (!partial || input.price !== undefined) {
    const price = Number(input.price);
    if (!Number.isFinite(price) || price <= 0) return 'Price must be greater than 0.';
  }
  if (!partial || input.stock_quantity !== undefined) {
    const qty = Number(input.stock_quantity);
    if (!Number.isInteger(qty) || qty < 0) return 'Stock quantity must be a non-negative integer.';
  }
  return null;
}

async function attachSellerInfo(client, products) {
  if (!products.length) return [];
  const sellerIds = [...new Set(products.map((item) => item.seller_id).filter(Boolean))];
  if (!sellerIds.length) return products;

  const { data: sellers } = await client
    .from('seller_public')
    .select('id, store_name, full_name, campus_location, bio, delivery_available')
    .in('id', sellerIds);

  const byId = new Map((sellers ?? []).map((seller) => [seller.id, seller]));
  return products.map((product) => ({
    ...product,
    seller: byId.get(product.seller_id) ?? null,
  }));
}

export async function listPublicProductsPage({
  categoryId = null,
  categoryIds = null,
  search = '',
  minPrice = null,
  maxPrice = null,
  inStockOnly = false,
  sort = 'newest',
  limit = 24,
  offset = 0,
} = {}) {
  const hasMin = minPrice !== null && minPrice !== '';
  const hasMax = maxPrice !== null && maxPrice !== '';
  const parsedMin = hasMin ? Number(minPrice) : null;
  const parsedMax = hasMax ? Number(maxPrice) : null;

  if (hasMin && (!Number.isFinite(parsedMin) || parsedMin < 0)) {
    return fail('Minimum price must be a valid non-negative number.');
  }
  if (hasMax && (!Number.isFinite(parsedMax) || parsedMax < 0)) {
    return fail('Maximum price must be a valid non-negative number.');
  }
  if (hasMin && hasMax && parsedMin > parsedMax) {
    return fail('Minimum price cannot exceed maximum price.');
  }

  const parsedLimit = Number(limit);
  const parsedOffset = Number(offset);
  if (!Number.isInteger(parsedLimit) || parsedLimit <= 0 || parsedLimit > 100) {
    return fail('Limit must be an integer between 1 and 100.');
  }
  if (!Number.isInteger(parsedOffset) || parsedOffset < 0) {
    return fail('Offset must be a non-negative integer.');
  }

  return withClient(async (client) => {
    let query = client
      .from('products')
      .select(PUBLIC_PRODUCT_SELECT, { count: 'exact' })
      .eq('status', 'active');

    if (Array.isArray(categoryIds) && categoryIds.length > 0) {
      query = query.in('category_id', categoryIds);
    } else if (categoryId) {
      query = query.eq('category_id', categoryId);
    }
    if (inStockOnly) query = query.gt('stock_quantity', 0);
    if (hasMin) query = query.gte('price', parsedMin);
    if (hasMax) query = query.lte('price', parsedMax);

    const cleanSearch = sanitizeSearchTerm(search);
    if (cleanSearch) {
      query = query.or(`title.ilike.%${cleanSearch}%,description.ilike.%${cleanSearch}%`);
    }

    if (sort === 'price_asc') {
      query = query.order('price', { ascending: true });
    } else if (sort === 'price_desc') {
      query = query.order('price', { ascending: false });
    } else {
      query = query.order('created_at', { ascending: false });
    }

    query = query.range(parsedOffset, parsedOffset + parsedLimit - 1);

    const { data, error, count } = await query;
    if (error) return normalizeError(error, 'Unable to load products.');

    const enriched = await attachSellerInfo(client, data ?? []);
    return ok({ items: enriched, totalCount: typeof count === 'number' ? count : enriched.length });
  });
}

export async function listPublicProducts(options = {}) {
  const result = await listPublicProductsPage(options);
  if (result.error) return result;
  return ok(result.data.items);
}

export async function getProductById(id) {
  if (!id) return fail('Product ID is required.');

  return withClient(async (client) => {
    const { data, error } = await client
      .from('products')
      .select(PUBLIC_PRODUCT_SELECT)
      .eq('id', id)
      .maybeSingle();

    if (error) return normalizeError(error, 'Unable to load product details.');
    if (!data) return fail('Product not found.');

    const [enriched] = await attachSellerInfo(client, [data]);
    return ok(enriched);
  });
}

export async function listSellerProducts() {
  return withClient(async (client) => {
    const { userId, error: authError } = await getAuthenticatedUserId(client);
    if (authError) return authError;

    const { data, error } = await client
      .from('products')
      .select(PUBLIC_PRODUCT_SELECT)
      .eq('seller_id', userId)
      .order('created_at', { ascending: false });

    if (error) return normalizeError(error, 'Unable to load your seller products.');
    return ok(data ?? []);
  });
}

export async function createProduct(input) {
  const validationError = validateProductFields(input);
  if (validationError) return fail(validationError);

  return withClient(async (client) => {
    const { userId, error: authError } = await getAuthenticatedUserId(client);
    if (authError) return authError;

    const { data, error } = await client
      .from('products')
      .insert({
        seller_id: userId,
        category_id: input.category_id || null,
        title: String(input.title).trim(),
        description: input.description ? String(input.description).trim() : null,
        price: Number(input.price),
        stock_quantity: Number(input.stock_quantity ?? 0),
        image_url: input.image_url || null,
        is_featured: Boolean(input.is_featured),
        campus_pickup_available: input.campus_pickup_available ?? true,
        seller_delivery_available: input.seller_delivery_available ?? false,
        status: input.status === 'inactive' ? 'inactive' : 'active',
      })
      .select(PUBLIC_PRODUCT_SELECT)
      .single();

    if (error) return normalizeError(error, 'Unable to create product listing.');
    return ok(data);
  });
}

export async function updateProduct(id, updates = {}) {
  if (!id) return fail('Product ID is required.');
  const validationError = validateProductFields(updates, { partial: true });
  if (validationError) return fail(validationError);

  const payload = {};
  if (updates.category_id !== undefined) payload.category_id = updates.category_id || null;
  if (updates.title !== undefined) payload.title = String(updates.title).trim();
  if (updates.description !== undefined) {
    payload.description = updates.description ? String(updates.description).trim() : null;
  }
  if (updates.price !== undefined) payload.price = Number(updates.price);
  if (updates.stock_quantity !== undefined) payload.stock_quantity = Number(updates.stock_quantity);
  if (updates.image_url !== undefined) payload.image_url = updates.image_url || null;
  if (updates.campus_pickup_available !== undefined) {
    payload.campus_pickup_available = Boolean(updates.campus_pickup_available);
  }
  if (updates.seller_delivery_available !== undefined) {
    payload.seller_delivery_available = Boolean(updates.seller_delivery_available);
  }
  if (updates.status === 'active' || updates.status === 'inactive') {
    payload.status = updates.status;
  }

  return withClient(async (client) => {
    const { data, error } = await client
      .from('products')
      .update(payload)
      .eq('id', id)
      .select(PUBLIC_PRODUCT_SELECT)
      .single();

    if (error) return normalizeError(error, 'Unable to update product.');
    return ok(data);
  });
}

export async function updateProductStatus(id, status) {
  if (status !== 'active' && status !== 'inactive') {
    return fail('Status must be "active" or "inactive".');
  }
  return updateProduct(id, { status });
}

export async function updateInventory(id, stockQuantity) {
  const qty = Number(stockQuantity);
  if (!Number.isInteger(qty) || qty < 0) {
    return fail('Stock quantity must be a non-negative integer.');
  }
  return updateProduct(id, { stock_quantity: qty });
}

export async function deleteProduct(id) {
  if (!id) return fail('Product ID is required.');

  return withClient(async (client) => {
    const { error } = await client.from('products').delete().eq('id', id);
    if (error) {
      if (error.code === '23503') {
        return fail(
          'This product has existing orders and cannot be deleted. Deactivate it instead.',
          '23503'
        );
      }
      return normalizeError(error, 'Unable to delete product.');
    }
    return ok(true);
  });
}
