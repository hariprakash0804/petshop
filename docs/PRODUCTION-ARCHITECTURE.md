# PetShop 2.0 — Production Architecture

## 1. System Architecture Diagram

```mermaid
flowchart LR
    U["Customer / Seller / Admin Browser"] -->|"HTTPS (TLS 1.3)"| CDN["Vercel Edge CDN / SPA Hosting"]
    U -->|"HTTPS /graphql, /api/* (or Vercel Rewrite)"| API["Render Web Service (Node.js 20 + Express + Apollo Server 4)"]
    U -->|"HTTPS GET (Cached Images)"| R2CDN["Cloudflare R2 + Public CDN"]
    API -->|"Prisma ORM (TLS + PgBouncer Pool)"| DB[("Neon / Supabase Managed PostgreSQL 16")]
    API -->|"S3 API (PutObject / DeleteObject)"| R2CDN
    API -->|"HTTPS REST API"| EMAIL["Resend / Brevo Transactional Email"]
    API -->|"HTTPS Webhook / Orders (INR)"| PAY["Razorpay Payment Gateway (Phase 9.6)"]
    API -->|"Optional >1 Instance: TLS Redis"| REDIS[("Upstash Redis (Rate Limit / PubSub)")]
    API -->|"Error Events & Structured Logs"| OBS["Sentry + Better Stack / Render Logs"]
    GH["GitHub Actions CI/CD"] -->|"Build & Deploy SPA"| CDN
    GH -->|"Test, Migrate & Deploy API"| API
```

## 2. Component & Security Boundaries

### 2.1 Browser → Frontend Hosting (Vercel)
- Serves the static Vite React 18 production bundle (`apps/web/dist`) over global HTTPS with Brotli/Gzip compression and SPA fallback routing (`vercel.json` rewrite `/* -> /index.html`).
- Optionally proxies `/graphql` and `/api/*` via Vercel Rewrites (or uses a custom subdomain `app.petshop.in` + `api.petshop.in`) so `HttpOnly` refresh cookies remain same-site without weakening `SameSite` protections.

### 2.2 Frontend → Backend API (Render Web Service)
- Runs the compiled `@petshop/api` Node.js 20 Express + Apollo Server 4 process (`node apps/api/dist/main.js`).
- Enforces `trust proxy = 1`, Helmet security headers, explicit `CORS` allowlist (`CLIENT_URL`), `express-rate-limit`, `X-Request-Id` correlation, GraphQL depth/complexity limits (`MAX_QUERY_DEPTH = 8`, `MAX_FIELD_COUNT = 150`), and JWT + RBAC authorization.
- Exposes `/health` (liveness) and `/ready` (PostgreSQL `SELECT 1` readiness) for host health checks.

### 2.3 Backend → Managed PostgreSQL (Neon)
- Connects over mandatory TLS (`?sslmode=require`) through Neon's built-in PgBouncer connection pooler for runtime queries, and a direct non-pooled connection (`DIRECT_URL`) for `prisma migrate deploy`.
- Enforces least-privilege database role separation in production; development seed scripts are never executed against production databases.

### 2.4 Backend → Object Storage & CDN (Cloudflare R2)
- Replaces `LocalDiskStorageProvider` in production with an S3-compatible `R2StorageProvider` implementing `ImageStorageProvider`.
- All uploads pass through backend MIME + magic-byte signature validation (`hasValidImageSignature`) and size limits (`MAX_IMAGE_SIZE_BYTES`) before upload with randomized UUID/hex keys.
- Public catalog/pet images are served via Cloudflare CDN with immutable cache headers; private seller KYC / veterinary compliance documents are stored in a private bucket/prefix accessed only via short-lived signed URLs for authorized admins.

### 2.5 Supporting Services
- **Transactional Email (Resend):** Replaces `DevLogEmailProvider` in production for verification, password reset, order, seller, and payout emails with SPF/DKIM/DMARC domain authentication.
- **Redis (Upstash — Optional until >1 API instance):** Single-instance API deployments use the built-in in-memory `express-rate-limit` store; horizontal scaling (>1 replica) adds Upstash Redis for shared rate-limit counters and SSE fan-out.
- **Monitoring (Sentry + Render/Better Stack):** Captures unhandled exceptions, `/ready` uptime probes, and Pino JSON logs with sensitive-field redaction.
- **Payments (Razorpay — Phase 9.6):** Server-side INR order creation, HMAC signature verification, and idempotent webhook processing (not activated until merchant KYC & credentials are approved).

## 3. Repository Deployment Compatibility Findings

1. **Cookie `SameSite` Policy (`apps/api/src/modules/auth/auth.graphql.ts`):** Currently hardcodes `sameSite: 'strict'` in production, which blocks cross-origin cookie transmission if `web` and `api` use different registrable domains. Must be configurable (`COOKIE_SAME_SITE`) or paired with same-site reverse proxying.
2. **Ephemeral Disk Uploads (`apps/api/src/modules/storage/storage.service.ts`):** `LocalDiskStorageProvider` writes to local `./uploads`, which is wiped on container restarts/deploys. Requires S3/R2 provider in Phase 9.4.
3. **Environment Configuration (`apps/api/src/config/env.ts`):** Currently allows `'development' | 'test' | 'production'`; should add `'staging'` and remove insecure fallback defaults in production/staging.
4. **Prisma Direct vs Pooled URLs (`apps/api/prisma/schema.prisma`):** Add `directUrl` support when using PgBouncer-pooled managed PostgreSQL so `prisma migrate deploy` runs reliably.
5. **CI/CD Missing:** No `.github/workflows/` directory exists yet; to be added in Phase 9.5.

## 4. Custom-Domain Cookie & CORS Strategy (Phase 9.2 Approved)
- **Domains:** `staging.petshop.in` + `api-staging.petshop.in` (staging); `petshop.in` + `api.petshop.in` (production).
- **Same-Site Cookies:** Setting `COOKIE_DOMAIN=.petshop.in` with `COOKIE_SAME_SITE=strict`, `COOKIE_SECURE=true`, and `httpOnly: true` enables secure refresh-token cookie sharing across the frontend and API subdomains without weakening `SameSite` to `None`.
- **CORS Allowlist:** Backend strictly allows `CLIENT_URL` (and optional `CORS_ORIGINS`) with `credentials: true` and rejects arbitrary origins.
