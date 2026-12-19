# GBI Gebeya — Seller & Admin MVP Workflow Specification

**Related Jira Issues:** `GGB-25`, `GGB-66`, `GGB-68`, `GGB-69`, `GGB-84`–`GGB-98`

## 1. Seller Onboarding State Machine

1. **`none`**: Default buyer state; cannot access Seller Studio or publish products.
2. **`pending`**: Created when a signed-in buyer submits the `/sell` onboarding form (`apply_for_seller()`). Public listing privileges remain **locked**.
3. **`approved`**: Granted only by an Administrator via `review_seller(p_user_id, true)` on `/admin/sellers`. Upgrades role to `seller` (unless already `admin`) and enables `/seller/*` studio routes and `product-images` uploads.
4. **`rejected`**: Set by an Administrator via `review_seller(p_user_id, false, reason)`. Rejection reason is displayed on `/sell`; seller cannot publish products, and may resubmit updated application details via **Reapply Now** (`apply_for_seller()` resets status to `pending` and clears `rejection_reason`).

## 2. MVP vs. Full-Scope Boundaries

### Implemented in MVP
- Protected `/admin` dashboard with platform metrics (`get_admin_dashboard_metrics()`: total users, pending/approved sellers, active products, active categories, recent/total orders), seller approval/rejection (`/admin/sellers`), and category management with create/rename/activate/deactivate/delete (`/admin/categories`).
- Seller onboarding (`/sell`) with dynamic onboarding checklist, store profile management (`store_name`, `campus_pickup_location`, `bio`, `delivery_available` surfaced safely via `public.seller_public`), product CRUD with field-level validation + image upload (`<= 2 MB`, JPEG/PNG/WebP), stock management, and **basic seller incoming order viewing** (`/seller/orders`).
- Database RLS + React `ProtectedRoute` defense-in-depth.

### Post-MVP Future Work (Deferred per MVP Prioritization Rule)
- Comprehensive Admin User Management & Account Suspension UI (`GGB-67`, `GGB-27`)
- Admin Product Moderation Queue (`GGB-70`)
- Global Admin Order Oversight (`GGB-71`)
- Advanced Seller Order Status Transitions & Tracking (`GGB-58`, `GGB-64`)
