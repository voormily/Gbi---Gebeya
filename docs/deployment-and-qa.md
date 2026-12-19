# GBI Gebeya — Free-Tier Deployment & QA Guide

**Related Jira Issues:** `GGB-72`, `GGB-78`, `GGB-79`, `GGB-80`, `GGB-83`

## 1. Cloudflare Pages Configuration (Free Tier)

- **Production branch:** `main`
- **Build command:** `npm run build`
- **Build output directory:** `dist`
- **Environment variables (Production & Preview):**
  - `VITE_SUPABASE_URL`
  - `VITE_SUPABASE_ANON_KEY`
  - `NODE_VERSION=22`
- **SPA Routing:** `public/_redirects` contains `/* /index.html 200` so direct browser refreshes on nested routes (`/products/:id`, `/seller/products`, `/admin`) resolve to `index.html` instead of returning `404`.

## 2. Automated CI & Test Coverage

GitHub Actions (`.github/workflows/ci.yml`) runs on every PR to `dev`/`main` and push to `main`:
1. `npm ci`
2. `npm run lint`
3. `npm test`
4. `npm run build` (using safe placeholder `VITE_*` values when repository vars are absent)

## 3. End-to-End QA Checklist

- **Security / Negative checks:**
  - Unauthenticated access to `/cart`, `/checkout`, `/orders`, `/sell`, `/admin` redirects to `/login`.
  - Buyers and `pending`/`rejected` sellers are blocked from `/seller/*` and `/admin/*`.
  - Oversized (`> 2 MB`) or non-image files are rejected by `validateImageFile()`.
- **Core Buyer Flow:** Register/Login → Browse/Search → Add to Cart → Checkout (`place_order`) → View & Cancel Pending Order.
- **Core Seller & Admin Flow:** Apply at `/sell` → Admin approves at `/admin/sellers` → Publish product + upload image → Buyer orders → Seller sees order item at `/seller/orders`.
