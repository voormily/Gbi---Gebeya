# GBI Gebeya — Backend Data Model, RLS & Service Contracts (Day 1)

**Author:** Dave (Backend & Data)  
**Related Jira Issues:** `GGB-16`, `GGB-29`, `GGB-46`, `GGB-45`  
**Status Notice:** Items below are explicitly labeled **Confirmed**, **Proposed**, or **Unresolved**. Samri and Abe should review **Proposed** and **Unresolved** sections before Day-2 implementation begins.

---

## 1. Environment & Supabase Foundation (`GGB-16`)

### Confirmed
- **Backend Platform:** Supabase free tier (PostgreSQL, Supabase Authentication, Supabase Storage, Row Level Security).
- **Environment Variables (`.env.example`):**
  - `VITE_SUPABASE_URL` — Supabase project URL.
  - `VITE_SUPABASE_ANON_KEY` — Public `anon` / publishable key (safe in Vite browser bundle because PostgreSQL RLS enforces access).
- **Security Rule:** `SUPABASE_SERVICE_ROLE_KEY` and database passwords must **never** appear in `VITE_*` variables, frontend code, Git commits, or GitHub Actions.

---

## 2. Database Architecture & Migration Plan

### Implemented Day-1 Migrations (`supabase/migrations/`)
1. `001_core_tables.sql` — `public.profiles`, `public.categories`, `public.products`, `updated_at` triggers, and `auth.users` auto-profile trigger (`handle_new_user`).
2. `002_core_rls.sql` — RLS helper functions (`is_admin`, `is_approved_seller`, `current_user_role`, `current_seller_status`, `current_account_status`), `public.seller_public` view, and RLS policies on `profiles`, `categories`, and `products`.

### Planned Day-2+ Non-Destructive Migrations (**Proposed**)
3. `003_seller_applications_and_storage.sql` — Seller application/store workflow (`seller_applications` / `seller_profiles` per `GGB-25`, `GGB-85`, `GGB-93`) + `product-images` Supabase Storage bucket & RLS policies (`GGB-96`).
4. `004_cart_and_orders.sql` — `cart_items`, `orders`, `order_items` (`GGB-59`, `GGB-60`) + transactional `place_order(...)` RPC (`GGB-63`) + RLS policies.

### Day-1 Core Entities (`001_core_tables.sql`)

| Table | Key Columns (Proposed) | Constraints & Notes |
| :--- | :--- | :--- |
| `public.profiles` (`GGB-29`) | `id` (PK → `auth.users.id`), `full_name`, `email`, `role`, `seller_status`, `account_status`, `phone`, `campus_location`, `profile_image_url`, `created_at`, `updated_at` | **No `password_hash`** (managed by Supabase Auth). Auto-created via `auth.users` trigger with `role='buyer'`, `seller_status='none'`, `account_status='active'`. |
| `public.categories` (`GGB-46`) | `id` (PK `uuid`), `name` (unique), `slug` (unique), `description`, `is_active`, `created_at`, `updated_at` | `char_length(trim(name)) >= 2`. Admin-managed; public reads active categories only. |
| `public.products` (`GGB-45`) | `id` (PK `uuid`), `seller_id` (FK → `profiles.id`), `category_id` (FK → `categories.id`), `title`, `description`, `price` (`numeric(10, 2)`), `stock_quantity` (`integer`), `image_url`, `is_featured`, `campus_pickup_available`, `seller_delivery_available`, `status`, `created_at`, `updated_at` | `price > 0`, `stock_quantity >= 0`, `status IN ('active', 'inactive', 'moderated')`. Indexed on `category_id`, `status`, `seller_id`, `created_at DESC`. |
| `public.seller_public` (view) | `id`, `full_name`, `campus_location` | Filtered to `seller_status='approved' AND account_status='active'`. Safely exposes seller name/location on product pages without exposing `email` or `phone`. |

### Planned Day-2+ Entities & Storage (**Proposed**)
- **Seller Application / Store Profile (`GGB-25`, `GGB-93`):** Store `store_name`, `bio`, `campus_pickup_location`, `delivery_available`, `approval_status`, `rejection_reason` and link approval transitions atomically to `profiles.seller_status` and `profiles.role`.
- **Shopping Cart (`GGB-59`):** `cart_items(id, user_id -> profiles.id, product_id -> products.id, quantity > 0, unique(user_id, product_id))` (simpler alternative to separate `carts` + `cart_items` tables).
- **Orders & Order Items (`GGB-60`):** `orders(id, buyer_id -> profiles.id, total_amount numeric(10,2), fulfillment_method, meetup_location, contact_phone, note, status, created_at)` and `order_items(id, order_id -> orders.id, product_id -> products.id ON DELETE RESTRICT, seller_id -> profiles.id, product_title_snapshot, unit_price_at_purchase numeric(10,2), quantity > 0)`.
- **Supabase Storage (`GGB-96`, Proposed):** Bucket `product-images`, allowed MIME types `image/jpeg`, `image/png`, `image/webp`, max size `2 MB` (free-tier safe), path prefix `{seller_id}/{product_id}/{filename}`, upload/delete RLS restricted to `is_approved_seller(auth.uid())` owning `{seller_id}`.

---

## 3. RLS & Authorization Matrix (`002_core_rls.sql` + Planned Day 2+)

| Resource | Anonymous / Guest | Buyer (`seller_status='none'`) | Seller (`pending` / `rejected`) | Seller (`approved`) | Administrator |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`profiles`** | No access | `SELECT`/`UPDATE` own profile (`role`, `seller_status`, `account_status` locked) | Same as Buyer | Same as Buyer | `SELECT`/`UPDATE` all |
| **`seller_public`** | `SELECT` approved sellers | `SELECT` approved sellers | `SELECT` approved sellers | `SELECT` approved sellers | `SELECT` approved sellers |
| **`categories`** | `SELECT` (`is_active=true`) | `SELECT` (`is_active=true`) | `SELECT` (`is_active=true`) | `SELECT` (`is_active=true`) | Full `SELECT`/`INSERT`/`UPDATE`/`DELETE` |
| **`products`** | `SELECT` (`status='active'` & approved active seller) | Same as Guest | Same as Guest (**cannot** `INSERT`/`UPDATE`/`DELETE` or expose products) | `SELECT` own + public; `INSERT`/`UPDATE`/`DELETE` own rows (cannot override `'moderated'`) | Full `SELECT`/`UPDATE`/`DELETE` |
| **`cart_items`** *(Day 2+)* | No access | Full CRUD on own rows | Full CRUD on own rows | Full CRUD on own rows | `SELECT` if needed |
| **`orders` / `order_items`** *(Day 2+)* | No access | `SELECT` own orders; create via `place_order` RPC | Same as Buyer | `SELECT` own buyer orders + `order_items` for own `seller_id` | `SELECT` all (oversight) |

---

## 4. Proposed Frontend-to-Data Service Contracts (For Samri & Abe Review)

### Standard Return Convention (**Proposed**)
Every async function in `src/services/` returns:
```js
{ data, error }
// Success: { data: <payload>, error: null }
// Failure: { data: null, error: { message: string, code?: string } }
// List queries return { data: [], error: null } on empty results.
```
React components (`src/pages/`, `src/components/`) must **never** call `supabase.from(...)` directly.

### Proposed Service Modules & Signatures
- **`authService`** (`src/services/authService.js`):
  - `signUp({ email, password, fullName, phone, campusLocation })`
  - `signIn({ email, password })`
  - `signOut()`
  - `getCurrentSession()`
  - `getCurrentProfile()`
  - `updateProfile({ fullName, phone, campusLocation })`
- **`categoryService`** (`src/services/categoryService.js`):
  - `listCategories({ includeInactive = false } = {})`
  - `createCategory({ name, slug, description })`
  - `updateCategory(id, updates)`
  - `deleteCategory(id)`
- **`productService`** (`src/services/productService.js`):
  - `listPublicProducts({ categoryId, search, limit, offset } = {})`
  - `getProductById(id)`
  - `listSellerProducts()`
  - `createProduct(input)`
  - `updateProduct(id, updates)`
  - `deleteProduct(id)`
- **`storageService`** (`src/services/storageService.js`):
  - `uploadProductImage(file, productId)` → `{ data: { path, publicUrl }, error }`
  - `deleteProductImage(path)`
- **`sellerService`** (`src/services/sellerService.js`):
  - `submitSellerApplication(input)`
  - `getMySellerApplication()`
  - `listSellerApplications({ status } = {})`
  - `reviewSellerApplication(userId, { approve, rejectionReason })`
- **`cartService`** (`src/services/cartService.js`):
  - `getCart()`
  - `addToCart(productId, quantity = 1)`
  - `updateCartItemQuantity(productId, quantity)`
  - `removeFromCart(productId)`
  - `clearCart()`
- **`orderService`** (`src/services/orderService.js`):
  - `createOrderFromCart({ fulfillmentMethod, meetupLocation, contactPhone, note })`
  - `listBuyerOrders()`
  - `listSellerOrderItems()`
  - `updateOrderStatus(orderId, status)` *(Full Scope)*

---

## 5. Decision Log

### Confirmed
- React + Vite + JavaScript frontend; Supabase (PostgreSQL, Auth, Storage, RLS); Cloudflare Pages; free-tier only (`General-Instructions/task.md`).
- Brand palette `#173F32`, `#D5A343`, `#F8F5EE`, `#BD6949` (`src/styles/tokens.css`).
- Credentials managed in `auth.users`; `public.profiles` contains **no `password_hash`**.
- Pending and rejected sellers cannot publish publicly visible products.
- No external payment gateway required for MVP checkout.

### Proposed (Awaiting Samri & Abe Sign-Off)
- `supabase/migrations/` filenames (`001_core_tables.sql`, `002_core_rls.sql`) and `snake_case` columns above.
- `{ data, error }` service return convention and module signatures in Section 4.
- Storing product image URL in `image_url` (or switching to `image_path` + signed/public URL helper).
- Single `cart_items` table keyed by `(user_id, product_id)` instead of a separate `carts` header table.
- Manual SQL promotion of the initial Administrator user in Supabase (`supabase/seed/` without committing real personal emails).

### Unresolved (Must Be Agreed Before Day 2/3 Implementation)
1. **Seller store fields (`GGB-29` vs `GGB-93`):** Keep seller application/store info in a dedicated `seller_profiles` / `seller_applications` table (recommended for clean separation) or directly on `profiles`?
2. **Product deletion vs. deactivation (`GGB-90`):** Use `status = 'inactive'` + `ON DELETE RESTRICT` from `order_items` (block delete with `409` message if orders exist), or add a `deleted_at` soft-delete timestamp?
3. **Multi-seller cart checkout (`GGB-54`):** Create one `orders` record per checkout (sellers view their own `order_items` rows) or split into one `orders` record per seller?
4. **Rejected seller re-application (`GGB-84`):** Can a rejected buyer edit and resubmit an application, or is rejection final unless reset by Admin?
5. **Email confirmation in Supabase Auth:** Confirm turning off email confirmation in dev/demo to avoid Supabase free-tier's 2-emails/hour limit.
6. **Styling approach (`GGB-17`):** Keep plain CSS + design tokens in `src/styles/` or introduce Tailwind?
