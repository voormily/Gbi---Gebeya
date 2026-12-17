# Samri — Your GBI Gebeya Frontend & UX Package (`Samri-Portion.zip`)

**Role:** Frontend & User Experience (`Samrawit Shewakena`)  
**Branch:** `Samri` → Pull Request into `dev` (Reviewed by Dave)  
**Jira Epics/Tickets Covered:** `GGB-9`, `GGB-10`, `GGB-11`, `GGB-12`, `GGB-13`, `GGB-15`, `GGB-17`, `GGB-18`, `GGB-35`–`GGB-44`, `GGB-50`–`GGB-56`, `GGB-100`

---

## 1. Before You Start

1. **Dave's backend (`Dave`) is already merged into `origin/dev` (`4973d24`)**, so `src/services/*`, `src/features/auth/*`, and `docs/contracts.md` are ready for you to pull right away.
2. Make sure you have your local `.env` file in the repo root (ask Dave privately for `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`; never commit `.env`).

---

## 2. How to Apply This Zip to Your Branch

Run these commands inside your local `Gbi---Gebeya` repository folder:

```bash
git status
git fetch origin
git checkout Samri
git merge origin/main
git merge origin/dev
```

Now **unzip `Samri-Portion.zip`** directly into the root of your `Gbi---Gebeya` repository folder (choose **"Replace / Overwrite files in destination"** when prompted).  
*(Delete `HOW_TO_WORK_IT_OUT.md` from the repo root before committing so only project code is committed.)*

Next, install packages and verify everything builds cleanly:

```bash
npm install
npm run lint
npm run build
npm run dev
```

Open the local URL in your browser and check:
- Desktop (`1280px+`) and mobile (`360px`) drawer toggle in the navbar
- Public routes: `/`, `/products`, `/products/:id`, `/login`, `/register`
- Protected buyer routes (signed-out users redirect to `/login`): `/profile`, `/cart`, `/checkout`, `/orders`

---

## 3. How to Commit & Open Your Pull Request (Across Sprints)

If you want your Git history to look clean across sprints instead of one giant commit, you can commit in logical batches:

1. **Sprint 1 — Foundation, Tokens, Layout & Auth UI (`GGB-9`, `GGB-10`, `GGB-12`, `GGB-15`, `GGB-17`):**
   ```bash
   git add package.json package-lock.json eslint.config.js .prettierrc index.html public/assets src/styles src/utils src/components src/layouts src/main.jsx src/App.jsx src/features/seller src/features/admin src/pages/LoginPage.jsx src/pages/RegisterPage.jsx src/pages/ProfilePage.jsx src/pages/NotFoundPage.jsx
   git commit -m "GGB-9, GGB-10, GGB-17: add GBI Gebeya design system, layout, router, and auth UI"
   ```
2. **Sprint 2 — Catalog, Search, Cart & Checkout (`GGB-11`, `GGB-35`–`GGB-44`, `GGB-50`–`GGB-56`, `GGB-100`):**
   ```bash
   git add src/pages/HomePage.jsx src/pages/ProductsPage.jsx src/pages/ProductDetailPage.jsx src/pages/CartPage.jsx src/pages/CheckoutPage.jsx src/pages/OrdersPage.jsx
   git commit -m "GGB-11, GGB-35, GGB-51, GGB-54: implement catalog, cart, checkout, and order history UI"
   ```
3. **Push & Open PR:**
   ```bash
   git push origin Samri
   ```
   Open a Pull Request on GitHub from **`Samri` → `dev`**, reference your Jira keys, and ask **Dave** to review and merge.

---

## 4. What Each Part of Your Code Does (For Your Demo & Q&A)

- **`src/styles/variables.css`, `global.css`, `components.css`, `home.css`, `pages.css`:** Implements the `#173F32` forest green, `#D5A343` gold, `#F8F5EE` warm cream, and `#BD6949` terracotta brand palette with responsive grids down to `360px` and accessible `:focus-visible` outlines.
- **`src/utils/roles.js` & `src/utils/routes.js`:** Centralizes role strings (`buyer`, `seller`, `admin`), seller approval states, order statuses, ETB formatting (`formatPrice`), and route constants matching `docs/contracts.md`.
- **`src/components/layout/Navbar.jsx`, `Footer.jsx`, `ProtectedRoute.jsx`, `MainLayout.jsx`:**
  - `Navbar` includes search, live cart badge (`gbi-cart-updated` event), role-aware links, and a mobile hamburger menu.
  - `ProtectedRoute` waits for `useAuth().loading`, redirects signed-out users to `/login`, and enforces `allowedRoles` and `requireApprovedSeller`.
- **`src/pages/HomePage.jsx`, `ProductsPage.jsx`, `ProductDetailPage.jsx`:** Fetch live categories and products through `categoryService` and `productService` (no direct `supabase` imports in UI), supporting keyword search, category pills, min/max price, in-stock toggle, and sorting.
- **`src/pages/CartPage.jsx`, `CheckoutPage.jsx`, `OrdersPage.jsx`:** Manage persistent cart items via `cartService`, submit atomic orders via `orderService.createOrderFromCart()` (supporting `campus_pickup` and `seller_delivery`), and let buyers cancel `pending` orders via `cancelPendingOrder()`.
- **`src/features/seller/*` & `src/features/admin/*` (Placeholders in your branch):** Lightweight route placeholders so `src/App.jsx` compiles cleanly before Abe merges his full Seller & Admin implementation.

---

## 5. Update Your Jira Tickets

Move your Sprint 1 & Sprint 2 tickets (`GGB-9`, `GGB-10`, `GGB-11`, `GGB-12`, `GGB-13`, `GGB-15`, `GGB-17`, `GGB-18`, `GGB-35`–`GGB-44`, `GGB-50`–`GGB-56`, `GGB-100`) to `In Progress` when you start, `In Review` when you open your PR, and `Done` after Dave merges it into `dev`.
