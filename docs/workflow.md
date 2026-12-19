# GBI Gebeya — Team Git, Review & Jira Workflow

**Related Jira Issues:** `GGB-14`, `GGB-19`, `GGB-82`

## 1. Branching Strategy

- **`main`**: Protected production branch auto-deployed to Cloudflare Pages. Never push directly to `main`.
- **`dev`**: Shared integration branch where all features are merged and verified before promoting `dev` → `main`.
- **Developer Branches**:
  - `Dave` — Backend, Supabase migrations, RLS & services
  - `Samri` — Frontend foundation, design system, buyer & auth UI
  - `Abe` — Seller/Admin workflows, QA/tests, CI/CD & documentation

## 2. Pull Requests & Review Rotation

- Open PRs from developer branches into `dev` using `.github/pull_request_template.md`.
- Review rotation:
  - **Abe** reviews **Dave**
  - **Dave** reviews **Samri**
  - **Samri** reviews **Abe**
- Before merging a PR, sync with `origin/dev`:
  ```bash
  git fetch origin
  git merge origin/dev
  ```
- If `package-lock.json` conflicts, run `npm install` to regenerate it cleanly rather than editing JSON by hand.

## 3. Repository Protection Reminder (`voormily`)

The repository owner (`voormily`) should enable GitHub branch protection rules on `main` (and `dev`):
- Require a Pull Request before merging
- Require status check `verify` (`.github/workflows/ci.yml`) to pass
- Require at least 1 approving review

## 4. Jira 4-Sprint Schedule (8-Day Window)

- **GGB Sprint 1 (Days 1–2):** Foundation, DB Schema, Auth & Shared Layout
- **GGB Sprint 2 (Days 3–4):** Marketplace Catalog, Search, Cart & Checkout
- **GGB Sprint 3 (Days 5–6):** Seller Onboarding, Product Management & Admin Workflows
- **GGB Sprint 4 (Days 7–8):** Automated Testing, CI/CD, Deployment, Docs & Final Demo
