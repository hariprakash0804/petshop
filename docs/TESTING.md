# PetShop 2.0 — Testing Strategy

## Test Pyramid
1. **Backend Unit & Integration Tests (`apps/api/tests/`)**:
   - `health.test.ts` — Express `/health` and GraphQL bootstrap
   - `rbac.unit.test.ts` — JWT signing/expiry, bcrypt, RBAC & Super Admin escalation guards
   - `storage.unit.test.ts` — Image MIME, size, and magic-byte signature validation
   - `auth.service.test.ts` & `auth.graphql.test.ts` — Registration, login, token rotation, reuse detection, concurrent refresh races
   - `catalog.integration.test.ts` — Live PostgreSQL CRUD, search, filtering, pagination, safe category archival
   - `shopping.integration.test.ts` — Guest cart, merge, stock limits, wishlist, Indian PIN & address IDOR
   - `checkout.integration.test.ts` — Backend pricing, expired coupons, idempotent COD checkout, concurrent last-item purchase, cancellation restock, returns
   - `marketplace.integration.test.ts` — Seller verification, expired credential suspension, wildlife & age blocks, moderation, handover & ownership transfer, payout restrictions
   - `admin.integration.test.ts` — PostgreSQL analytics, customer suspension + token revocation, CSV formula-injection escaping, settings
   - `engagement.integration.test.ts` — Verified-purchase reviews, notification deduplication & ownership, messaging isolation, support internal notes, banner CTR
   - `security.audit.test.ts` — GraphQL complexity DoS limits, XSS sanitization, concurrent payout race prevention, `/uploads` security headers, tampered JWT rejection
2. **Frontend Component & UI Tests (`apps/web/src/__tests__/`)**:
   - Vitest + React Testing Library covering `App`, `ProductCard`, `HomePage`, and `WishlistStore`.
3. **End-to-End Browser Tests (`e2e/`)**:
   - Playwright configuration and critical journey specs (`e2e/petshop.spec.ts`).

## Running Tests
```bash
npm run test --workspace=@petshop/api -- --runInBand
npm run test --workspace=@petshop/web
```


---

## Phase 8.1 E2E & Accessibility Verification

### Commands
- Backend integration & unit suites (PostgreSQL):
  `npm run test --workspace=@petshop/api -- --runInBand`
- Frontend unit/component suites:
  `npm run test --workspace=@petshop/web`
- Playwright E2E & Accessibility suites (Chromium):
  `npx playwright test`

### E2E Coverage (`e2e/petshop.spec.ts` & `e2e/a11y.spec.ts`)
- Homepage storefront rendering and navigation to `/products` and `/pets`.
- Unauthenticated redirect protection on `/admin`, `/seller`, `/account`, `/checkout`.
- Customer registration, product browsing, product detail navigation, cart drawer & `/cart` flow.
- Customer login, RBAC enforcement against admin (`adminDashboardOverview`) and seller (`mySellerOrders`) GraphQL operations, cross-user order isolation (`myOrder`), and forged/expired JWT rejection (`UNAUTHENTICATED`).
- Session persistence across full-page reload via silent `refreshToken` bootstrapping (`/seller/register`).
- WCAG 2.2 AA baseline checks across `/`, `/products`, `/pets`, `/cart`, `/login`, and `/register`.
