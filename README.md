# PetShop 2.0

Production-oriented multi-vendor pet supplies e-commerce platform and regulated live-pet marketplace built with TypeScript, React 18, Node.js, Express, Apollo Server 4, PostgreSQL, and Prisma ORM.

---

## Core Capabilities

- **Customer E-Commerce:** Dynamic catalog with variants, PostgreSQL search & filtering, persistent & guest shopping carts (with login merge), wishlists, multi-step checkout, order tracking, returns, and downloadable INR GST PDF invoices.
- **Multi-Vendor & Live-Pet Marketplace:** Seller onboarding and credential verification, separate `Product` vs `LivePetListing` domain models, enquiry/purchase-request/in-person handover workflows, Tamil Nadu / India animal-welfare rules, and seller commission/payout ledgers.
- **India-First Configuration:** `INR` (`₹`) integer-paise arithmetic, `en-IN` formatting, `Asia/Kolkata` timezone, Indian mobile & 6-digit PIN validation, configurable versioned GST engine (`CGST`/`SGST`/`IGST`), PIN-code shipping zones, and privacy consent/export/deletion workflows.
- **Production Integrations (Configured & Mock-Tested):** Razorpay Standard Checkout & webhooks, Resend transactional email & Svix webhooks, Cloudflare R2 public/private object storage, Sentry error scrubbing, Pino structured logging, and GitHub Actions CI/CD.
- **Admin Dashboard:** Analytics, customer/seller/product/pet moderation, inventory & low-stock alerts, financial reconciliation, GST & shipping zone management (`/admin/tax`, `/admin/shipping-zones`), and live operations monitoring (`/admin/operations`).

## Technology Stack

- **Frontend (`apps/web`):** React 18, Vite 6, TypeScript, Tailwind CSS, React Router v6, Zustand, TanStack Query, React Hook Form, Zod, Lucide React, Recharts.
- **Backend (`apps/api`):** Node.js 20+, Express, Apollo Server 4 (GraphQL), Prisma ORM (`6.19.3`), PostgreSQL 16, JWT + `HttpOnly` rotating refresh cookies, bcrypt v6, Helmet, Pino, Multer, PDFKit, AWS S3 SDK (Cloudflare R2), Resend SDK.
- **Shared (`packages/shared`):** TypeScript enums, permission keys, India constants, and Zod schemas.
- **Testing:** Jest + Supertest (`apps/api`), Vitest + React Testing Library (`apps/web`), Playwright Chromium (`e2e/`).

## Monorepo Structure

```text
petshop-2.0/
├── .github/workflows/       # CI, security scan, staging & production deploy workflows
├── apps/
│   ├── api/                 # Express + Apollo GraphQL API, Prisma schema & migrations
│   └── web/                 # React 18 + Vite storefront, seller & admin portals
├── packages/
│   └── shared/              # Shared Zod schemas, RBAC permissions, India constants
├── docs/                    # Technical, operational, compliance & user documentation
├── e2e/                     # Playwright E2E and WCAG 2.2 AA accessibility suites
├── docker-compose.yml       # Local PostgreSQL 16 container
├── playwright.config.ts
├── .env.example
└── .env.production.example
```

## Quick Start (Local Development)

### Prerequisites
- Node.js `>=20.0.0`, npm `>=10.0.0`
- PostgreSQL 16 (local installation or `docker compose up -d`)

### Setup & Run
```bash
# 1. Install workspace dependencies
npm install

# 2. Copy environment template and adjust local DB credentials if needed
cp .env.example .env

# 3. Build shared package and generate Prisma client
npm run build --workspace=@petshop/shared
npx prisma generate --schema=apps/api/prisma/schema.prisma

# 4. Apply migrations and seed development/demo data (NEVER run db:seed in production)
npx prisma migrate deploy --schema=apps/api/prisma/schema.prisma
npm run db:seed

# 5. Start API (port 4000) and Web (port 5173)
npm run dev
```

### Verification Commands
```bash
npm run build                                         # Build shared -> api -> web
npm run typecheck                                     # TypeScript check across all workspaces
npm run lint                                          # ESLint check
npm run test --workspace=@petshop/api -- --runInBand  # 17 Jest suites (70 tests)
npm run test --workspace=@petshop/web                 # 4 Vitest files (6 tests)
npx playwright test                                   # 11 Playwright E2E & a11y tests
```

## Documentation Index

Start with [docs/INDEX.md](docs/INDEX.md) for the complete documentation map, or jump directly to:
- [Architecture](docs/ARCHITECTURE.md)
- [Developer Onboarding](docs/DEVELOPER-ONBOARDING.md)
- [Environment & Secrets](docs/ENVIRONMENT-AND-SECRETS.md)
- [Database & Migrations](docs/DATABASE-AND-MIGRATIONS.md)
- [API Reference](docs/API-REFERENCE.md)
- [Security Architecture](docs/SECURITY-ARCHITECTURE.md)
- [Business Operations](docs/BUSINESS-OPERATIONS.md)
- [India Compliance Operations](docs/INDIA-COMPLIANCE-OPERATIONS.md)
- [Payment & Financial Operations](docs/PAYMENT-AND-FINANCIAL-OPERATIONS.md)
- [Email & Notification Operations](docs/EMAIL-AND-NOTIFICATION-OPERATIONS.md)
- [Deployment & Release](docs/DEPLOYMENT-AND-RELEASE.md)
- [Operations Handbook](docs/OPERATIONS-HANDBOOK.md)
- [Testing & QA](docs/TESTING-AND-QA.md)
- User Manuals: [Admin](docs/ADMIN-USER-MANUAL.md) | [Seller](docs/SELLER-USER-MANUAL.md) | [Customer](docs/CUSTOMER-USER-MANUAL.md)

## Known Limitations & External Dependencies
- Live payments (`PAYMENT_PROVIDER=cod` default), live emails (`EMAIL_PROVIDER=devlog` default), Cloudflare R2 (`STORAGE_PROVIDER=local` default), and public live-pet sales remain disabled until provider credentials, DNS, and CA/legal reviews are completed.
- See [docs/PHASE-8-FINAL-AUDIT.md](docs/PHASE-8-FINAL-AUDIT.md) and [docs/TESTING-AND-QA.md](docs/TESTING-AND-QA.md) for dependency advisories and external verification status.
