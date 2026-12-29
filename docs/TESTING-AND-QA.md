# PetShop 2.0 — Testing & Quality Assurance

## 1. Automated Test Suites & Verified Counts

| Suite | Command | Verified Scope & Counts |
| :--- | :--- | :--- |
| **API Jest (Unit + PG Integration)** | `npm run test --workspace=@petshop/api -- --runInBand` | **17 suites, 70 tests passed** against local PostgreSQL 16 (`petshop_dev`) |
| **Web Vitest (Unit + Component)** | `npm run test --workspace=@petshop/web` | **4 test files, 6 tests passed** |
| **Playwright E2E & Accessibility** | `npx playwright test` | **11 tests passed** (`e2e/petshop.spec.ts` `5/5`, `e2e/a11y.spec.ts` `6/6`) |
| **Typecheck & Lint** | `npm run typecheck` & `npm run lint` | **0 errors, 0 warnings** across `@petshop/shared`, `@petshop/api`, `@petshop/web` |

## 2. Mocked vs Live External Integration Boundary
- **Locally Tested (Live PostgreSQL 16):** Auth/RBAC, refresh rotation, catalog, cart/wishlist, checkout, inventory concurrency, seller/marketplace welfare rules, GST, invoices, shipping zones, privacy, operational alerts, and `FOR UPDATE SKIP LOCKED` email recovery worker.
- **Mock-Tested:** `CloudflareR2StorageProvider` (mocked `S3Client`), `RazorpayPaymentProvider` (mocked `fetch` & `MockPaymentProvider`), and `ResendEmailProvider` (mocked `Resend` SDK & Svix signatures).
- **Not Yet Externally Tested:** Live Neon PostgreSQL branches, live Cloudflare R2 buckets, live Razorpay sandbox transactions, and live Resend email delivery (awaiting provider credentials).
