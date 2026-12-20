# GBI Gebeya  Backend Data Model, RLS & Service Contracts

**Owner:** Dave (Backend & Data)  
**Related Jira Issues:** `GGB-16`, `GGB-29`, `GGB-45`, `GGB-46`, `GGB-6`, `GGB-20`–`GGB-24`, `GGB-26`, `GGB-30`–`GGB-33`, `GGB-47`–`GGB-49`, `GGB-54`, `GGB-57`, `GGB-59`–`GGB-63`, `GGB-74`, `GGB-88`, `GGB-93`–`GGB-98`, `GGB-101`, `GGB-102`

---

## 1. Environment & Supabase Client (`GGB-16`)

- **Supabase Client:** `src/services/supabaseClient.js` exports `{ supabase, isSupabaseConfigured, requireSupabase }`.
- **Environment Variables (`.env.example`):**
  - `VITE_SUPABASE_URL`
  - `VITE_SUPABASE_ANON_KEY`
- **Security Rule:** Never expose `SUPABASE_SERVICE_ROLE_KEY` or database passwords in `VITE_*` variables, frontend code, Git commits, or GitHub Actions.

---

## 2. Database Migrations (`supabase/migrations/`)

Run in numerical order in the Supabase SQL Editor (non-destructive):

1. `001_core_tables.sql`  `public.profiles` (1-to-1 with `auth.users(id)`, **no `password_hash`**), `handle_new_user()` trigger defaulting signups to `role='buyer'`, `public.categories`, and `public.products`.
2. `002_core_rls.sql`  RLS helper functions (`is_admin`, `is_approved_seller`, `current_user_role`, `current_seller_status`, `current_account_status`), `public.seller_public` view, and RLS policies on `profiles`, `categories`, `products`.
3. `003_seller_and_storage.sql`  `public.seller_profiles`, `apply_for_seller()` & `review_seller()` RPCs, refreshed `public.seller_public` view (with `store_name`), and `product-images` Supabase Storage bucket (2 MB max; JPEG/PNG/WebP) + RLS policies.
4. `004_cart_and_orders.sql`  `public.cart_items`, `public.orders`, `public.order_items`, and transactional RPCs `place_order()`, `cancel_pending_order()`, `get_seller_order_items()`.
5. `005_profile_avatars.sql`  `profile-avatars` Supabase Storage bucket (2 MB max; JPEG/PNG/WebP) + owner RLS policies (`GGB-23`).
6. `006_admin_metrics_and_seller_public.sql`  Appends sanitized `bio` and `delivery_available` to `public.seller_public` (`GGB-85`) and adds admin-only `get_admin_dashboard_metrics()` RPC (`GGB-66`).
7. `007_order_status_state_machine.sql`  Adds `is_valid_order_status_transition()`, `enforce_order_status_transition()` trigger on `public.orders.status`, and `update_order_status()` RPC with atomic stock restoration on cancellation (`GGB-64`).
8. `008_decouple_admin_account.sql`  Decouples `admin` accounts from buyer/seller flows: excludes admins from `is_approved_seller()` & `seller_public`, blocks admins in `cart_items` RLS, `seller_profiles` own-store updates, `apply_for_seller()`, `review_seller()` approvals, and `place_order()`.
9. **Seeds (`supabase/seed/`):**
   - `seed_catalog.sql` (`GGB-49`)  Idempotent 5 campus categories + 8 sample campus products (once an approved seller exists).
   - `admin_promote.sql`  Manual template to promote an initial administrator by email.

---

## 3. Database Tables, Views & RPCs

### Tables & View
- `public.profiles(id, full_name, email, role, seller_status, account_status, phone, campus_location, profile_image_url, created_at, updated_at)`
- `public.seller_profiles(user_id, store_name, bio, campus_pickup_location, delivery_available, approval_status, rejection_reason, reviewed_by, reviewed_at, created_at, updated_at)`
- `public.categories(id, name, slug, description, is_active, created_at, updated_at)`
- `public.products(id, seller_id, category_id, title, description, price, stock_quantity, image_url, is_featured, campus_pickup_available, seller_delivery_available, status, created_at, updated_at)`
- `public.cart_items(id, user_id, product_id, quantity, created_at, updated_at)`
- `public.orders(id, buyer_id, total_amount, fulfillment_method, meetup_location, contact_phone, note, status, created_at, updated_at)`
- `public.order_items(id, order_id, product_id, seller_id, product_title_snapshot, unit_price_at_purchase, quantity, created_at)`
- `public.seller_public` *(View)*: `id`, `store_name`, `full_name`, `campus_location`, `bio` (sanitized), `delivery_available` for approved active sellers only (never exposes `email` or `phone`).

### RPC Functions (`SECURITY DEFINER`)
- `apply_for_seller(p_store_name, p_campus_pickup_location, p_bio, p_delivery_available)` → `seller_profiles`
- `review_seller(p_user_id, p_approve, p_rejection_reason)` → `seller_profiles` (Admin only)
- `place_order(p_fulfillment_method, p_meetup_location, p_contact_phone, p_note)` → `order_id uuid` (atomic stock lock + decrement + cart clear)
- `cancel_pending_order(p_order_id)` → `orders` (restores stock atomically)
- `get_seller_order_items()` → seller's order items joined with order fulfillment & buyer name (Approved Seller only)
- `get_admin_dashboard_metrics()` → `{ total_users, pending_sellers, approved_sellers, active_products, active_categories, total_orders, recent_orders_7d }` (Admin only)
- `update_order_status(p_order_id, p_new_status)` → `orders` (enforces `pending -> confirmed -> ready -> completed` and `pending -> cancelled` with atomic stock restoration; Admin/Order Seller for valid transitions, Buyer for `pending -> cancelled`)

---

## 4. Implemented Service Layer (`src/services/` & `src/features/auth/`)

All async service functions return `{ data, error }` (`error` is `null` or `{ message, code? }`). UI components never import `supabase` directly.

- **`src/services/authService.js`:** `signUp`, `signIn`, `signOut`, `getCurrentSession`, `getCurrentProfile`, `updateProfile`, `updateProfileImage`, `changePassword`, `onAuthStateChange`
- **`src/features/auth/AuthProvider.jsx` & `useAuth.js`:** `{ user, profile, loading, isAuthenticated, isAdmin, isApprovedSeller, signUp, signIn, signOut, refreshProfile }`
- **`src/services/categoryService.js`:** `listCategories`, `createCategory`, `updateCategory`, `deleteCategory`
- **`src/services/productService.js`:** `listPublicProducts`, `getProductById`, `listSellerProducts`, `createProduct`, `updateProduct`, `updateProductStatus`, `updateInventory`, `deleteProduct`
- **`src/services/storageService.js`:** `validateImageFile`, `extractStoragePathFromUrl`, `uploadProductImage`, `deleteProductImage`, `uploadProfileImage`, `deleteProfileImage`
- **`src/services/sellerService.js`:** `submitSellerApplication`, `getMySellerApplication`, `updateSellerStoreProfile`, `listSellerApplications`, `reviewSellerApplication`, `getAdminDashboardMetrics`
- **`src/services/cartService.js`:** `getCart` (`{ items, itemCount, totalAmount }`), `addToCart`, `updateCartItemQuantity`, `removeFromCart`, `clearCart`
- **`src/services/orderService.js`:** `createOrderFromCart`, `listBuyerOrders`, `getBuyerOrderById`, `cancelPendingOrder`, `listSellerOrderItems`, `updateOrderStatus`

---

## 5. Remaining Decisions / Pending Live Verification
- **Email confirmation:** Recommended **off** in Supabase Auth Settings during dev/demo to avoid the 2-emails/hour free-tier cap.
- **Multi-seller checkout:** Implemented as **one `orders` record per checkout** with `order_items` scoped per `seller_id` via `get_seller_order_items()`.
- **Product deletion with orders:** `order_items.product_id` uses `ON DELETE RESTRICT`; `productService.deleteProduct()` returns a clear message instructing sellers to deactivate (`status = 'inactive'`) instead.
- **Live DB verification:** Migrations `001`–`006` and `seed_catalog.sql` must be executed in the Supabase SQL Editor and tested once `.env` is populated with your project's URL and `anon` key.
