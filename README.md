# GBI Gebeya

A university-focused campus marketplace connecting student **buyers**, approved **sellers**, and **administrators** within the university community.

## Tech Stack (Free-Tier Only)

- **Frontend:** React 19, Vite 6, React Router, JavaScript, CSS Design Tokens
- **Backend & Data:** Supabase (PostgreSQL, Row Level Security, Authentication, Storage)
- **CI/CD & Hosting:** GitHub Actions + Cloudflare Pages (`public/_redirects` SPA support)
- **Testing & Quality:** Vitest, React Testing Library, jsdom, ESLint, Prettier

## Key Features (MVP)

- **Authentication & Accounts:** Registration, login, persistent sessions, profile & password updates, and role-based access (`buyer`, `seller`, `admin`).
- **Marketplace & Discovery:** Category browsing, keyword search, price/stock filtering, sorting, product detail view, and related items.
- **Cart & Campus Checkout:** Persistent shopping cart, stock-verified atomic order creation (`place_order`), buyer order history, and pending order cancellation (`cancel_pending_order`).
- **Seller Onboarding & Studio:** Seller application (`/sell`), admin approval workflow, product listing CRUD, image uploads (`<= 2 MB`, JPEG/PNG/WebP), stock management, and incoming order viewing.
- **Admin Portal:** Protected dashboard (`/admin`), seller application review (`/admin/sellers`), and category management (`/admin/categories`).

## Quick Start

```bash
npm install
cp .env.example .env   # Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm run dev
```

Verify quality checks locally:

```bash
npm run lint
npm test
npm run build
```

## Seeding Subcategories & Sample Products

1. **Run the subcategory migration** in the Supabase SQL Editor:
   - Execute `supabase/migrations/010_category_subcategories.sql` (adds nullable `categories.parent_id` and inserts all subcategories idempotently without modifying the 5 top-level categories).
2. **Set environment variables** (never commit your service role key):
   - `SUPABASE_URL`  Your Supabase project URL (falls back to `VITE_SUPABASE_URL` if set in `.env`)
   - `SUPABASE_SERVICE_ROLE_KEY`  Project service role key (bypasses RLS strictly for seeding)
   - `SEED_SELLER_ID`  UUID of an existing approved seller in `public.seller_profiles.user_id`
   - Optional: `USD_TO_ETB_RATE` (default `55`), `DRY_RUN=true` (preview without writing rows)
3. **Run the idempotent seed script** (Node 20+):

   ```bash
   # PowerShell
   $env:SUPABASE_URL="https://your-project-id.supabase.co"
   $env:SUPABASE_SERVICE_ROLE_KEY="your-service-role-key"
   $env:SEED_SELLER_ID="your-seller-user-id"
   node supabase/seed/seed.mjs

   # Or bash / macOS / Linux
   SUPABASE_URL="https://your-project-id.supabase.co" \
   SUPABASE_SERVICE_ROLE_KEY="your-service-role-key" \
   SEED_SELLER_ID="your-seller-user-id" \
   node supabase/seed/seed.mjs
   ```

   Re-running is safe and skips existing products by deterministic ID and normalized title. Data comes from DummyJSON (Clothing, Dorm Essentials, Electronics), Open Food Facts (Food & Snacks, keeping only items with a name and image), Open Library (Textbooks with covers), and a curated Local Ethiopian Snacks array using local placeholder images.

## Architecture

[![GBI Gebeya Architecture](docs/assets/architecture.svg)](docs/assets/architecture.svg)

Open the [full-size SVG](docs/assets/architecture.svg) to zoom in and click node links directly to source files on GitHub.

## Documentation

- [Local Setup Guide](docs/setup.md)
- [Team Workflow & Branching](docs/workflow.md)
- [Backend & Service Contracts](docs/contracts.md)
- [Seller & Admin Workflow](docs/seller-admin-workflow.md)
- [Deployment & QA Guide](docs/deployment-and-qa.md)
