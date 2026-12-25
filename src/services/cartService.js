/**
 * Shopping Cart Service (`cartService.js`)
 *
 * Manages persisted cart items in `public.cart_items` for the authenticated buyer.
 *
 * Exports:
 * - `getCart`: fetches cart rows joined with product info and returns `{ items, itemCount, totalAmount }`.
 * - `addToCart`: verifies product is active and in stock before upserting quantity (checks combined stock).
 * - `updateCartItemQuantity`: updates quantity (or removes the row if `quantity <= 0`) within available stock.
 * - `removeFromCart` / `clearCart`: deletes a single product or empties the user's cart.
 *
 * Note: Authoritative stock & price enforcement happens again inside the `place_order` RPC at checkout.
 */
import { fail, getAuthenticatedUserId, normalizeError, ok, withClient } from './serviceHelpers.js';

function summarizeCart(rows) {
  const items = rows.map((row) => {
    const unitPrice = Number(row.product?.price ?? 0);
    const lineSubtotal = Number((unitPrice * row.quantity).toFixed(2));
    return {
      id: row.id,
      product_id: row.product_id,
      quantity: row.quantity,
      line_subtotal: lineSubtotal,
      product: row.product,
    };
  });

  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const totalAmount = Number(
    items.reduce((sum, item) => sum + item.line_subtotal, 0).toFixed(2)
  );

  return { items, itemCount, totalAmount };
}

export async function getCart() {
  return withClient(async (client) => {
    const { userId, error: authError } = await getAuthenticatedUserId(client);
    if (authError) return authError;

    const { data, error } = await client
      .from('cart_items')
      .select(
        `
        id,
        product_id,
        quantity,
        product:products(
          id,
          seller_id,
          title,
          price,
          stock_quantity,
          image_url,
          status,
          campus_pickup_available,
          seller_delivery_available
        )
      `
      )
      .eq('user_id', userId)
      .order('created_at', { ascending: true });

    if (error) return normalizeError(error, 'Unable to load shopping cart.');
    return ok(summarizeCart(data ?? []));
  });
}

export async function addToCart(productId, quantity = 1) {
  if (!productId) return fail('Product ID is required.');
  const qty = Number(quantity);
  if (!Number.isInteger(qty) || qty <= 0) {
    return fail('Quantity must be a positive integer.');
  }

  return withClient(async (client) => {
    const { userId, error: authError } = await getAuthenticatedUserId(client);
    if (authError) return authError;

    const { data: product, error: productError } = await client
      .from('products')
      .select('id, title, stock_quantity, status')
      .eq('id', productId)
      .maybeSingle();

    if (productError) return normalizeError(productError, 'Unable to verify product.');
    if (!product || product.status !== 'active') {
      return fail('This product is not currently available.');
    }
    if (product.stock_quantity <= 0) {
      return fail('This product is out of stock.');
    }

    const { data: existing } = await client
      .from('cart_items')
      .select('id, quantity')
      .eq('user_id', userId)
      .eq('product_id', productId)
      .maybeSingle();

    const nextQuantity = (existing?.quantity ?? 0) + qty;
    if (nextQuantity > product.stock_quantity) {
      return fail(`Only ${product.stock_quantity} unit(s) available in stock.`);
    }

    const { data, error } = await client
      .from('cart_items')
      .upsert(
        { user_id: userId, product_id: productId, quantity: nextQuantity },
        { onConflict: 'user_id,product_id' }
      )
      .select('*')
      .single();

    if (error) return normalizeError(error, 'Unable to add item to cart.');
    return ok(data);
  });
}

export async function updateCartItemQuantity(productId, quantity) {
  if (!productId) return fail('Product ID is required.');
  const qty = Number(quantity);
  if (!Number.isInteger(qty)) return fail('Quantity must be a whole number.');
  if (qty <= 0) return removeFromCart(productId);

  return withClient(async (client) => {
    const { userId, error: authError } = await getAuthenticatedUserId(client);
    if (authError) return authError;

    const { data: product, error: productError } = await client
      .from('products')
      .select('stock_quantity, status')
      .eq('id', productId)
      .maybeSingle();

    if (productError) return normalizeError(productError, 'Unable to verify stock.');
    if (!product || product.status !== 'active') {
      return fail('This product is no longer available.');
    }
    if (qty > product.stock_quantity) {
      return fail(`Only ${product.stock_quantity} unit(s) available in stock.`);
    }

    const { data, error } = await client
      .from('cart_items')
      .update({ quantity: qty })
      .eq('user_id', userId)
      .eq('product_id', productId)
      .select('*')
      .single();

    if (error) return normalizeError(error, 'Unable to update cart quantity.');
    return ok(data);
  });
}

export async function removeFromCart(productId) {
  if (!productId) return fail('Product ID is required.');

  return withClient(async (client) => {
    const { userId, error: authError } = await getAuthenticatedUserId(client);
    if (authError) return authError;

    const { error } = await client
      .from('cart_items')
      .delete()
      .eq('user_id', userId)
      .eq('product_id', productId);

    if (error) return normalizeError(error, 'Unable to remove item from cart.');
    return ok(true);
  });
}

export async function clearCart() {
  return withClient(async (client) => {
    const { userId, error: authError } = await getAuthenticatedUserId(client);
    if (authError) return authError;

    const { error } = await client.from('cart_items').delete().eq('user_id', userId);
    if (error) return normalizeError(error, 'Unable to clear shopping cart.');
    return ok(true);
  });
}
