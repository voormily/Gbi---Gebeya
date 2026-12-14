# GBI Gebeya — Authoritative Project Definition

## 1. Purpose

This document serves as the authoritative project definition for **GBI Gebeya**. It must be read by all three developers and their coding agents prior to beginning any daily assignment.

Its purpose is to define the complete intended application, establish shared technical and quality expectations, clarify team ownership, and outline the constraints and success criteria for the project. Rather than describing only Day 1 tasks, this document defines what GBI Gebeya is intended to become while distinguishing between the full product vision and minimum viable deliverables.

---

## 2. Project Identity

- **Project Name:** GBI Gebeya
- **Concept:** A university-focused e-commerce marketplace that connects buyers and sellers within the university community.

### Principal User Roles

- **Buyer:** University community members who browse products, manage a shopping cart, place orders, and track their order history.
- **Seller:** University community members who onboard to sell items, manage their seller profile, publish and maintain product listings, manage stock, and process incoming orders.
- **Administrator:** Platform maintainers who oversee marketplace operations, manage users and categories, review and approve sellers, and moderate product listings.

### Core User Journeys

- **Buyer:** Browse marketplace → discover product → view details → add to cart → checkout → receive a persistent order record → view order history.
- **Seller:** Submit onboarding request → await administrator approval → access seller functionality → publish/manage products → receive and manage orders.
- **Administrator:** Access protected dashboard → review seller applications → approve/reject sellers → manage categories → oversee users and marketplace listings.

> **Note:** Do not invent additional roles or assume unconfirmed business rules (such as university email domain restrictions, campus delivery logistics, or payment gateway integrations) unless explicitly confirmed by the team.

---

## 3. Technology Foundation

The team has agreed on the following technology stack and infrastructure direction:

- **Frontend:** React, Vite, JavaScript
- **Backend & Data Platform:** Supabase, PostgreSQL
- **Authentication:** Supabase Authentication
- **File & Media Storage:** Supabase Storage
- **Hosting & Deployment:** Cloudflare Pages
- **Version Control & Automation:** GitHub and GitHub Actions

**Free-Tier Mandate:** The project must prioritize free-tier services across all platforms and must not require paid subscriptions, paid hosting, or unexpected billing.

---

## 4. Team Ownership

Responsibilities are divided into three primary ownership areas to ensure clear accountability:

### Dave — Backend and Data
- Authentication and user management.
- Database design and migrations.
- Supabase integration and security policies (e.g., Row Level Security).
- Product and category data services.
- Cart, checkout, and order business logic.

### Samri — Frontend and User Experience
- React application foundation.
- Shared components and layouts.
- Buyer marketplace and product interfaces.
- Cart and checkout interfaces.
- Seller and administrator interfaces.
- Responsive design.

### Abe — Seller Operations, Integration and Quality
- Seller management and approval workflows.
- Seller-specific business functionality.
- Administrative management and moderation.
- Integration testing and quality assurance.
- GitHub Actions, deployment, and documentation.

> **Collaboration Expectation:** These are ownership areas, not permission to work exclusively in isolation. All three members must actively contribute to testing, peer code reviews, and cross-layer integration.

---

## 5. Product Requirements

Given the eight-day development timeline, the team must distinguish between **Minimum Viable Deliverables (MVP)** required for a working end-to-end demonstration and **Full Product Scope** features that expand the platform as time permits.

### MVP Prioritization Rule
- MVP requirements strictly take priority over Full Product Scope.
- Full-scope features must not delay the completion, integration, testing, or deployment of MVP features.
- If time becomes limited, unfinished enhancements should be documented as future work rather than implemented at the expense of working core functionality.

### 5.1 Authentication and Accounts

**Minimum Viable Deliverables:**
- User registration and login.
- Logout and persistent session handling.
- Role-based access control distinguishing Buyers, Sellers, and Administrators.

**Full Product Scope:**
- User profile viewing and editing.
- Comprehensive account management (e.g., password updates, account status controls).

### 5.2 Marketplace and Product Discovery

**Minimum Viable Deliverables:**
- Marketplace homepage displaying available listings.
- Product catalog and category-based browsing.
- Product detail pages showing descriptions, pricing, availability, and images.

**Full Product Scope:**
- Keyword search across listings.
- Multi-criteria filtering (e.g., by category, price, availability) and sorting.

### 5.3 Seller Management

**Minimum Viable Deliverables:**
- Seller registration or onboarding request flow.
- Seller approval workflow enforced before full selling privileges are granted. Sellers with pending or rejected applications cannot publish publicly visible products; only approved sellers may publish listings.
- Product creation, publishing, editing, and removal.
- Product image upload and management.

**Full Product Scope:**
- Dedicated seller profiles visible to buyers.
- Detailed stock and availability management (e.g., low-stock or out-of-stock states).

### 5.4 Shopping and Orders

**Minimum Viable Deliverables:**
- Shopping cart with item addition, removal, and quantity management.
- Automatic calculation of cart totals.
- Checkout workflow resulting in persistent order creation. An external payment gateway is **not** required for the MVP; checkout must successfully create a persistent order record, while payment and fulfillment arrangements remain separate implementation decisions.
- Basic buyer order history and seller order viewing.

**Full Product Scope:**
- Full seller order management workflows.
- End-to-end order status tracking visible to both buyers and sellers.

### 5.5 Administration

**Minimum Viable Deliverables:**
- Administrative dashboard accessible only to Administrators.
- Seller management, including reviewing and approving/rejecting seller applications.
- Category management (creating and maintaining product categories).

**Full Product Scope:**
- Comprehensive user management.
- Product moderation (flagging, hiding, or removing non-compliant listings).
- Broader marketplace oversight and operational reporting.

---

## 6. Pending Implementation Decisions

This document establishes what the application must do. The following implementation details are intentionally left to be finalized separately by the team in dedicated technical contracts, schemas, or daily assignments:

- Exact PostgreSQL database schemas, table structures, and migration files.
- Specific API/service function signatures and data-fetching contracts.
- Visual design systems, wireframes, and component styling libraries.
- Specific checkout payment mechanics (e.g., simulated checkout vs. cash-on-delivery/in-person campus handoff).
- Detailed seller verification criteria (e.g., whether university ID verification is required).
- Specific order status state machines and transition rules.

---

## 7. Engineering and Quality Objectives

All code and infrastructure produced for GBI Gebeya must adhere to the following standards:

- **Single Integrated Application:** All features must live within and integrate into one unified codebase and deployed application.
- **Modular Architecture:** Maintain a clear separation of concerns between pages, reusable UI components, feature modules, service/data-access logic, and shared utilities. Centralize database access through appropriate services rather than scattering queries inconsistently throughout UI components, while avoiding unnecessary architectural complexity.
- **Maintainability:** Keep code clean, readable, and consistently organized.
- **Security and Role-Based Authorization:** Protect user data and strictly enforce permissions through both Supabase Row Level Security (RLS) and application-level route/UI protection—hiding a button alone is not authorization. Specifically:
  - Buyers must not access seller or administrator functionality.
  - Sellers must only manage their own products and permitted order operations.
  - Administrators must have the necessary privileges to manage platform operations.
- **Data Integrity:** Enforce database constraints and input validation to prevent malformed or inconsistent data.
- **Secure Media Handling:** Store and serve product images securely using Supabase Storage with appropriate access policies.
- **Pre-Integration Testing:** Test features thoroughly before merging into shared branches.
- **Usability and Responsiveness:** Ensure interfaces are functional and usable across desktop and mobile screen sizes.
- **Resilient UI States:** Provide clear loading indicators and actionable error messages for asynchronous operations.
- **Simplicity:** Avoid unnecessary complexity, premature optimization, or over-engineering.

---

## 8. Collaboration and Academic Requirements

GBI Gebeya is a three-member **Software Engineering Tools and Practices** group assessment conducted over an **eight-day development period**. Engineering process and collaboration are evaluated alongside the final product.

The team must maintain:

- **Visible Individual Contributions:** Every member's work must be clearly traceable in version control and issue tracking.
- **Jira Issue Tracking:** Track tasks, assign ownership, and keep issue statuses updated throughout the eight days.
- **Branching Strategy:** Work on separate developer/feature branches rather than committing directly to the main branch.
- **Meaningful Commits:** Write clear, descriptive commit messages reflecting logical units of work.
- **Pull Requests and Peer Reviews:** Submit changes via pull requests and conduct constructive peer reviews before merging.
- **Merge-Conflict Resolution:** Resolve merge conflicts cleanly without overwriting teammates' work.
- **Testing and Code Quality:** Maintain automated or documented test coverage and consistent code quality checks.
- **GitHub Actions CI/CD:** Configure automated checks and continuous deployment pipelines for approved changes.
- **Secret Protection:** Manage configuration through environment variables; never commit API keys, credentials, or secrets to the repository.
- **Documentation:** Maintain an accurate `README.md` and supporting technical documentation.
- **Public Demonstration URL:** Deploy the application to a publicly accessible URL via Cloudflare Pages.
- **Individual Accountability:** Every team member must be able to demonstrate and clearly explain their own contributions during evaluation.

---

## 9. Project Constraints

- **No Paid Hosting:** Hosting must remain strictly within free-tier limits (Cloudflare Pages, Supabase Free Tier).
- **No Unexpected Charges:** Do not enable paid add-ons, paid services, or billing accounts without explicit unanimous team approval.
- **Lean Dependencies:** Avoid introducing unnecessary third-party libraries, frameworks, or infrastructure.
- **Deadline-Driven Prioritization:** The eight-day timeline requires strict scope management.
- **Quality Over Quantity:** Working, integrated, and tested core features are strictly more important than a large number of unfinished or broken features.

---

## 10. Definition of Success

Final delivery of GBI Gebeya is considered successful when all of the following criteria are met:

1. **Public Accessibility:** The live application is accessible through a public Cloudflare Pages URL.
2. **Core Role Journeys Work:** Primary buyer, seller, and administrator workflows function end-to-end without blocking errors.
3. **Enforced Security:** Authentication, session persistence, and role-based permissions are properly enforced.
4. **Data Persistence:** Marketplace data (users, categories, products, images, carts, and orders) persists reliably in Supabase.
5. **Functional Commerce Flows:** Core shopping cart, checkout, and order workflows operate accurately.
6. **Verified Quality:** The application has been tested, and CI/CD pipelines run cleanly.
7. **Demonstrated Collaboration:** GitHub history (branches, commits, pull requests, reviews) and Jira records clearly show active participation from all three members.
8. **Complete Documentation:** Repository documentation (`README.md` and technical docs) accurately reflects the built system.
9. **Team Readiness:** All three developers can confidently demonstrate the application and explain their individual contributions.
