# PetShop 2.0 — Environment Variables & Secrets Management

All backend variables are validated at startup via `validateEnv` in [env.ts](file:///d:/petshop/apps/api/src/config/env.ts). Templates live in [.env.example](file:///d:/petshop/.env.example) and [.env.production.example](file:///d:/petshop/.env.production.example).

## 1. Application Environment Variables (`apps/api`)

| Variable | Purpose | Required | Secret | Placeholder |
| :--- | :--- | :--- | :--- | :--- |
| `NODE_ENV` | `development \| test \| staging \| production` | Yes | No | `production` |
| `PORT` | HTTP listen port | Yes | No | `4000` |
| `TRUST_PROXY` | Express proxy hops (Render = `1`) | Yes | No | `1` |
| `CLIENT_URL` | Primary frontend origin (`https://` in staging/prod) | Yes | No | `https://petshop.in` |
| `CORS_ORIGINS` | Optional comma-separated extra origins | No | No | `` |
| `DATABASE_URL` | Pooled PostgreSQL URL (`sslmode=require&pgbouncer=true`) | Yes | **Yes** | `postgresql://...@ep-pooler.neon.tech/db?sslmode=require&pgbouncer=true` |
| `DIRECT_URL` | Direct PostgreSQL URL for `prisma migrate deploy` | Staging/Prod | **Yes** | `postgresql://...@ep-direct.neon.tech/db?sslmode=require` |
| `JWT_ACCESS_SECRET` | HS256 access token secret (`>=32` chars in staging/prod) | Yes | **Yes** | `<64-char-random-hex>` |
| `JWT_REFRESH_SECRET` | Refresh token secret (must differ from access secret) | Yes | **Yes** | `<64-char-random-hex>` |
| `JWT_ACCESS_EXPIRES_IN` | Access token TTL | Yes | No | `15m` |
| `JWT_REFRESH_EXPIRES_DAYS` | Refresh token & cookie TTL (days) | Yes | No | `7` |
| `COOKIE_SECURE` | `true` in staging/production | Yes | No | `true` |
| `COOKIE_DOMAIN` | Subdomain cookie sharing (`.petshop.in`) | Staging/Prod | No | `.petshop.in` |
| `COOKIE_SAME_SITE` | `strict \| lax \| none` (defaults `strict` in staging/prod) | No | No | `strict` |
| `RATE_LIMIT_WINDOW_MS` | Rate-limit window (ms) | Yes | No | `900000` |
| `RATE_LIMIT_MAX_REQUESTS` | Max requests per IP per window | Yes | No | `300` |
| `LOG_LEVEL` | Pino log level | Yes | No | `info` |
| `APP_VERSION` | Release/version tag in logs & `/health` | No | No | `2.0.0` |
| `SENTRY_DSN` | Sentry error tracking DSN | No | **Yes** | `` |
| `SENTRY_TRACES_SAMPLE_RATE` | `0.0` – `1.0` | No | No | `0.1` |
| `EMAIL_RECOVERY_INTERVAL_MS` | Recovery worker poll interval (ms, min `5000`) | No | No | `60000` |
| `STORAGE_PROVIDER` | `local \| r2` | Yes | No | `r2` |
| `R2_ACCOUNT_ID`, `R2_PUBLIC_BUCKET`, `R2_PRIVATE_BUCKET`, `R2_PUBLIC_BASE_URL` | Cloudflare R2 bucket/CDN config | When `r2` | No | `petshop-public-media` |
| `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Cloudflare R2 S3 API credentials | When `r2` | **Yes** | `<r2-secret>` |
| `PAYMENT_PROVIDER` | `cod \| razorpay \| mock` | Yes | No | `cod` |
| `RAZORPAY_ENVIRONMENT` | `sandbox \| live` | When `razorpay` | No | `sandbox` |
| `RAZORPAY_KEY_ID` | Razorpay public key (`rzp_test_*` / `rzp_live_*`) | When `razorpay` | No | `rzp_test_...` |
| `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Razorpay server & webhook secrets | When `razorpay` | **Yes** | `<secret>` |
| `EMAIL_PROVIDER` | `devlog \| resend` | Yes | No | `resend` |
| `EMAIL_FROM_ADDRESS`, `EMAIL_FROM_NAME` | Verified sender identity | Yes | No | `noreply@petshop.in` |
| `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET` | Resend API & Svix webhook secret | When `resend` | **Yes** | `<secret>` |

## 2. Frontend Variables (`apps/web` — Public Only)
- `VITE_API_URL`, `VITE_GRAPHQL_URL` — never place backend secrets in `VITE_*` variables.

## 3. GitHub Actions Environment Secrets
Stored separately in GitHub `staging` and `production` environments: `DIRECT_URL`, `RENDER_STAGING_DEPLOY_HOOK` / `RENDER_PRODUCTION_DEPLOY_HOOK`, `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`.

## 4. Secret Exposure Response Checklist
1. Revoke the compromised key in the provider console (Neon/R2/Razorpay/Resend/JWT).
2. Generate and store a replacement secret in Render/GitHub secrets.
3. Redeploy the API to activate the new secret and invalidate affected JWT/refresh sessions if JWT secrets rotated.
4. Inspect `AuditLog`, `OperationalEvent`, and provider logs for unauthorized usage.
