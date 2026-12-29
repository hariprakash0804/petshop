# PetShop 2.0 — System Architecture

## 1. High-Level System Architecture

```mermaid
flowchart TB
    Browser["Browser (React 18 SPA + Zustand + TanStack Query)"]
    Browser -->|"HTTPS /graphql, /api/* (Same-Site .petshop.in)"| API["Express + Apollo Server 4 (apps/api)"]
    Browser -->|"SSE GET /api/notifications/stream"| API
    Browser -->|"Razorpay Standard Checkout JS"| RZP["Razorpay Gateway (INR)"]

    subgraph Backend["Backend Modules (apps/api/src/modules)"]
      Auth["Auth & RBAC (JWT + Refresh Rotation)"]
      Catalog["Catalog, Categories, Brands, Cart, Wishlist"]
      Checkout["Pricing, GST Tax, Coupons, Shipping Zones, Orders, Invoices"]
      Marketplace["Sellers, LivePetListing, Welfare Compliance, Commissions"]
      Payments["PaymentService + RazorpayProvider + Webhooks"]
      Notif["NotificationService + EmailService + Recovery Worker"]
      Storage["ImageStorageProvider (LocalDisk / Cloudflare R2)"]
      Monitor["MetricsService + AlertingService + Sentry Wrapper"]
    end

    API --> Backend
    Backend -->|"Prisma ORM (Pooled DATABASE_URL / Direct DIRECT_URL)"| PG[("PostgreSQL 16 (12 Migrations)")]
    Storage -->|"S3 API"| R2[("Cloudflare R2 (Public & Private Buckets)")]
    Notif -->|"Resend SDK"| Resend["Resend Email + Svix Webhooks"]
    Payments -->|"HTTPS REST + HMAC Webhooks"| RZP
```

## 2. Communication & Protocol Boundaries
- **GraphQL (`/graphql`):** Primary API for catalog, cart, checkout, marketplace, admin analytics, GST/shipping config, privacy, and operations monitoring, protected by depth (`<= 8`) and field-count (`<= 150`) complexity rules.
- **REST (`/api/*`):** Used where binary/raw payloads or streaming are required:
  - `/health` & `/ready` (liveness & DB readiness)
  - `/api/uploads/*` (multipart uploads & signed private document URLs)
  - `/api/invoices/:orderId/pdf` (PDFKit invoice downloads)
  - `/api/admin/reports/:reportType/export` (CSV exports)
  - `/api/notifications/stream` (SSE real-time notifications)
  - `/api/webhooks/razorpay` & `/api/webhooks/resend` (`express.raw()` HMAC/Svix verified)

## 3. Core Lifecycles

### 3.1 Authentication & Refresh Rotation
1. `login` issues a short-lived `15m` JWT access token (in-memory Zustand store on client) and an `HttpOnly` rotating refresh token cookie (`petshop_refresh_token`, SHA-256 hashed in `RefreshToken`).
2. `refreshToken` validates the token hash, revokes the used token atomically, and issues a new token in the same `familyId`; reuse of a revoked token revokes the entire token family.
3. On SPA reload, [App.tsx](file:///d:/petshop/apps/web/src/App.tsx) runs a singleton-guarded `BootstrapRefresh` to restore memory session state cleanly.

### 3.2 Order, GST & Payment Lifecycle
`placeOrder` runs inside `prisma.$transaction`: validates stock, recalculates pricing server-side, atomically decrements `Inventory` + writes `InventoryTransaction`, creates immutable `Order` / `OrderItem` / `Payment` (`PENDING`) / `SellerOrder` / `SellerCommission`, and clears purchased cart items. Razorpay payments confirm via server-verified checkout signature or deduplicated `PaymentWebhookEvent`.

### 3.3 Email Delivery & Recovery Worker Lifecycle
`NotificationService.dispatch` persists `NotificationDelivery` (`QUEUED` → `ACCEPTED` / `FAILED` / `DEAD_LETTERED`). Overdue `FAILED` deliveries are reclaimed by [email-recovery.worker.ts](file:///d:/petshop/apps/api/src/modules/notifications/email-recovery.worker.ts) using PostgreSQL `FOR UPDATE OF nd SKIP LOCKED` with a persistent 2-minute `claimToken` + `claimExpiresAt` lease and stale-worker fencing.
