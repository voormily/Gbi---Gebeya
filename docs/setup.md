# GBI Gebeya  Local Setup & Development Guide

**Related Jira Issues:** `GGB-16`, `GGB-19`

## 1. Prerequisites

- **Node.js** 20+ (LTS) and **npm**
- **Git**
- Access to the team's free-tier **Supabase** project URL and public `anon` key

## 2. Clone & Install

```bash
git clone https://github.com/voormily/Gbi---Gebeya.git
cd Gbi---Gebeya
npm install
```

## 3. Environment Configuration

Copy `.env.example` to `.env` and populate the public client keys shared privately by Dave:

```bash
cp .env.example .env
```

Required variables:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Never commit `.env` or any `SUPABASE_SERVICE_ROLE_KEY` / database password.

## 4. Database Migrations & Seed Data (`supabase/`)

Run the SQL scripts in numerical order inside the Supabase SQL Editor:
1. `supabase/migrations/001_core_tables.sql`
2. `supabase/migrations/002_core_rls.sql`
3. `supabase/migrations/003_seller_and_storage.sql`
4. `supabase/migrations/004_cart_and_orders.sql`
5. `supabase/migrations/005_profile_avatars.sql`
6. `supabase/migrations/006_admin_metrics_and_seller_public.sql`
7. `supabase/migrations/007_order_status_state_machine.sql`
8. `supabase/migrations/008_decouple_admin_account.sql`
9. `supabase/seed/seed_catalog.sql`
10. *(Optional)* `supabase/seed/admin_promote.sql` to grant `admin` role to a dedicated test account

## 5. Folder Structure & Architecture Decisions

- `src/pages/`  Buyer-facing marketplace, auth, cart, checkout, order history, and profile pages.
- `src/features/auth/`  Auth context provider (`AuthProvider.jsx`) and `useAuth()` hook.
- `src/features/seller/`  Seller onboarding (`/sell`), dashboard, listings CRUD, and incoming orders.
- `src/features/admin/`  Protected admin dashboard (`/admin`), seller review, and category management.
- `src/components/`  Reusable UI primitives (`common/`) and shared layout/route guards (`layout/`).
- `src/services/`  All Supabase API/RPC calls returning uniform `{ data, error }` objects; UI components never import `supabase` directly.
- `src/styles/`  Design tokens, shared components, and page layouts.
- `src/__tests__/`  Vitest + React Testing Library automated test suites (mocked service layer, zero live DB mutations).
- `supabase/`  Non-destructive PostgreSQL migrations, RLS policies, RPCs, and seed scripts.
- `.github/`  Pull request template and GitHub Actions CI workflow (`verify`).

**Key decisions:** Free-tier React + Vite + JavaScript (no TypeScript, no custom Express backend); Supabase PostgreSQL + Auth + Storage + Row Level Security enforce authorization at the DB layer alongside React `ProtectedRoute`; Cloudflare Pages SPA refreshes handled via `public/_redirects`.

## 6. Available npm Scripts

- `npm run dev`  Start the Vite development server
- `npm run lint`  Run ESLint across all JavaScript/JSX files
- `npm run format`  Format source files with Prettier
- `npm test`  Run the Vitest test suite (`vitest run`)
- `npm run build`  Build production bundle into `dist/`
