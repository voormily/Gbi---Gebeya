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

## Documentation

- [Local Setup Guide](docs/setup.md)
- [Team Workflow & Branching](docs/workflow.md)
- [Backend & Service Contracts](docs/contracts.md)
- [Seller & Admin Workflow](docs/seller-admin-workflow.md)
- [Deployment & QA Guide](docs/deployment-and-qa.md)
