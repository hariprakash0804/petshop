# PetShop 2.0 — Environment Variables Reference

All backend environment variables are validated at startup via Zod in [env.ts](file:///d:/petshop/apps/api/src/config/env.ts). Invalid or missing required variables terminate startup immediately.

## 1. Backend Variables (`apps/api`)

| Variable | Purpose | Required Environments | Secret | Example Placeholder | Validation Rules |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `NODE_ENV` | Active runtime environment | All | No | `production` | Enum: `development`, `test`, `staging`, `production` |
| `PORT` | HTTP server listen port | All | No | `4000` | Positive integer |
| `TRUST_PROXY` | Reverse proxy hops (`express` `trust proxy`) | All | No | `1` | Non-negative integer (Render = `1`) |
| `CLIENT_URL` | Primary frontend origin for CORS & CSRF | All | No | `https://petshop.in` | Valid URL; must use `https://` in `staging`/`production` |
| `CORS_ORIGINS` | Optional comma-separated extra allowed origins | Optional | No | `` | Exact origins; trimmed & deduplicated |
| `DATABASE_URL` | Pooled PostgreSQL runtime connection | All | **Yes** | `postgresql://user:pass@ep-pooler.neon.tech/db?sslmode=require&pgbouncer=true` | Non-empty; rejects `localhost`/`127.0.0.1`/`postgres:postgres` & requires `sslmode=require` in `staging`/`production` |
| `DIRECT_URL` | Direct PostgreSQL URL for `prisma migrate deploy` | `staging`, `production` (recommended in dev) | **Yes** | `postgresql://user:pass@ep-direct.neon.tech/db?sslmode=require` | Required non-empty with `sslmode=require` in `staging`/`production` |
| `JWT_ACCESS_SECRET` | HS256 signing secret for access tokens | All | **Yes** | `<64-char-hex>` | `>= 32` chars in `staging`/`production`; dev defaults forbidden |
| `JWT_REFRESH_SECRET` | Secret for refresh-token signing | All | **Yes** | `<64-char-hex>` | `>= 32` chars, different from `JWT_ACCESS_SECRET`, no dev defaults |
| `JWT_ACCESS_EXPIRES_IN` | Access token TTL | All | No | `15m` | String duration |
| `JWT_REFRESH_EXPIRES_DAYS` | Refresh token TTL & cookie `maxAge` (days) | All | No | `7` | Positive integer |
| `COOKIE_SECURE` | Sets `Secure` attribute on `HttpOnly` cookie | All | No | `true` | Must be `true` in `staging`/`production` or when `COOKIE_SAME_SITE=none` |
| `COOKIE_DOMAIN` | Cookie domain for subdomain sharing | `staging`, `production` | No | `.petshop.in` | Optional string (e.g. `.petshop.in`) |
| `COOKIE_SAME_SITE` | `SameSite` attribute (`strict`, `lax`, `none`) | Optional | No | `strict` | Defaults to `strict` in `staging`/`production`, `lax` in `development`/`test` |
| `RATE_LIMIT_WINDOW_MS` | Rate-limit window in milliseconds | All | No | `900000` | Positive integer |
| `RATE_LIMIT_MAX_REQUESTS` | Max requests per IP per window | All | No | `300` | Positive integer |
| `LOG_LEVEL` | Pino log verbosity | All | No | `info` | `fatal`, `error`, `warn`, `info`, `debug`, `trace`, `silent` |
| `SENTRY_DSN` | Error tracking DSN (Phase 9.9) | Optional | **Yes** | `` | Optional string |

## 2. Frontend Variables (`apps/web` — Vite)

> **Security Rule:** Only `VITE_*` variables are embedded in the client bundle. Never place database URLs, JWT secrets, or API keys in `VITE_*` variables.

| Variable | Purpose | Required Environments | Secret | Example Placeholder |
| :--- | :--- | :--- | :--- | :--- |
| `VITE_API_URL` | Base URL for REST/SSE endpoints (`/api/notifications/stream`) | `staging`, `production` | No | `https://api.petshop.in` |
| `VITE_GRAPHQL_URL` | Full GraphQL endpoint URL | `staging`, `production` | No | `https://api.petshop.in/graphql` |

### 3. Recommended Neon Runtime Pool Parameters
- Append `?sslmode=require&pgbouncer=true&connection_limit=10&pool_timeout=15&connect_timeout=10` to `DATABASE_URL` in staging/production.
- Append `?sslmode=require&connect_timeout=10` to `DIRECT_URL` (no `pgbouncer=true`).

### 4. Object Storage Variables (Cloudflare R2)

| Variable | Purpose | Required Environments | Secret | Example Placeholder |
| :--- | :--- | :--- | :--- | :--- |
| `STORAGE_PROVIDER` | Active storage backend (`local` or `r2`) | All | No | `r2` |
| `R2_ACCOUNT_ID` | Cloudflare Account ID | When `STORAGE_PROVIDER=r2` | No | `<account-id>` |
| `R2_ACCESS_KEY_ID` | R2 S3 API Access Key ID | When `STORAGE_PROVIDER=r2` | **Yes** | `<access-key-id>` |
| `R2_SECRET_ACCESS_KEY` | R2 S3 API Secret Access Key | When `STORAGE_PROVIDER=r2` | **Yes** | `<secret-access-key>` |
| `R2_PUBLIC_BUCKET` | Public bucket for product/pet/banner media | When `STORAGE_PROVIDER=r2` | No | `petshop-public-media` |
| `R2_PRIVATE_BUCKET` | Private bucket for seller KYC & vet certificates | When `STORAGE_PROVIDER=r2` | No | `petshop-private-docs` |
| `R2_PUBLIC_BASE_URL` | Public HTTPS CDN domain for `R2_PUBLIC_BUCKET` | When `STORAGE_PROVIDER=r2` | No | `https://media.petshop.in` |

### 5. Payment Gateway Variables (Razorpay)

| Variable | Purpose | Required Environments | Secret | Example Placeholder |
| :--- | :--- | :--- | :--- | :--- |
| `PAYMENT_PROVIDER` | Active payment adapter (`cod`, `razorpay`, `mock`) | All | No | `razorpay` |
| `RAZORPAY_ENVIRONMENT` | Key mode enforcement (`sandbox` or `live`) | When `PAYMENT_PROVIDER=razorpay` | No | `sandbox` |
| `RAZORPAY_KEY_ID` | Razorpay public key (`rzp_test_*` or `rzp_live_*`) | When `PAYMENT_PROVIDER=razorpay` | No | `rzp_test_xxxxxxxx` |
| `RAZORPAY_KEY_SECRET` | Razorpay API secret (server-only) | When `PAYMENT_PROVIDER=razorpay` | **Yes** | `<secret>` |
| `RAZORPAY_WEBHOOK_SECRET` | HMAC secret for `X-Razorpay-Signature` | When `PAYMENT_PROVIDER=razorpay` | **Yes** | `<webhook-secret>` |

### 6. Transactional Email Variables (Resend)

| Variable | Purpose | Required Environments | Secret | Example Placeholder |
| :--- | :--- | :--- | :--- | :--- |
| `EMAIL_PROVIDER` | Active email adapter (`devlog` or `resend`) | All | No | `resend` |
| `EMAIL_FROM_ADDRESS` | Verified sender email address | All | No | `noreply@petshop.in` |
| `EMAIL_FROM_NAME` | Sender display name | All | No | `PetShop 2.0` |
| `RESEND_API_KEY` | Resend server API key | When `EMAIL_PROVIDER=resend` | **Yes** | `<re_api_key>` |
| `RESEND_WEBHOOK_SECRET` | Svix signing secret for `/api/webhooks/resend` | When `EMAIL_PROVIDER=resend` | **Yes** | `<whsec_secret>` |
