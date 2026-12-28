# PetShop 2.0 — Architecture Overview

## Monorepo Layout
- `apps/web`: React 18 + Vite + Tailwind CSS + TanStack Query + Zustand SPA.
- `apps/api`: Node.js + Express + Apollo Server 4 + Prisma ORM + PostgreSQL.
- `packages/shared`: Shared Zod schemas, enums, and RBAC permission constants.

## State & Data Flow
1. **Frontend State**:
   - **TanStack Query** manages server state (catalog, cart, wishlist, customer profile, addresses, orders).
   - **Zustand** manages UI state (`cartStore` drawer/toast, `wishlistStore` guest IDs, `authStore` in-memory access token & user claims).
2. **Backend Layering**:
   - `GraphQL Resolver (thin) → Service Class (Zod validation, RBAC/ownership checks, Prisma transactions) → PostgreSQL`.
   - Request-scoped **DataLoaders** prevent N+1 queries on catalog and wishlist relations.

## Guest Cart & Wishlist Synchronization
- Unauthenticated shoppers receive a UUID `petshop_guest_cart_id` sent via `x-guest-cart-id`.
- Guest carts persist in PostgreSQL `Cart(sessionId)` with all pricing computed exclusively on the backend.
- On login/registration, `mergeGuestCart` combines quantities for identical variants, clamps or skips out-of-stock/unavailable items, deletes the guest cart row, and returns warnings if any quantities were adjusted.
- Guest wishlist product IDs are persisted in `localStorage` and merged via `mergeGuestWishlist` upon login.
