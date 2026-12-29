# PetShop 2.0 — Security Architecture

## 1. Authentication & Session Security
- **Passwords:** Hashed with `bcrypt` (`^6.0.0`, cost factor 10).
- **Access Tokens:** Short-lived (`15m`) HS256 JWTs stored only in client memory (never `localStorage`).
- **Refresh Tokens:** Stored as SHA-256 hashes in PostgreSQL `RefreshToken`, delivered via `HttpOnly`, `Secure` (in staging/production), `SameSite=Strict` (`.petshop.in`) cookies. Implements atomic rotation and family revocation on token reuse detection.
- **CSRF & CORS:** `assertCsrfOrigin` validates `Origin`/`Referer` against `ALLOWED_ORIGINS` (`https://petshop.in` / `https://staging.petshop.in`). `cors()` rejects all unapproved origins.

## 2. API, Input & File Security
- **GraphQL Limits:** Introspection disabled in `staging`/`production`; query depth `<= 8`, field count `<= 150`; error stack traces masked in deployed environments.
- **XSS & URL Sanitization:** [sanitize.ts](file:///d:/petshop/apps/api/src/utils/sanitize.ts) uses an iterative state-machine tag parser + `URL`-parser validation (`sanitizeSafeUrl`).
- **File Uploads:** MIME, extension consistency, size (`<= 5 MB`), and magic-byte signature validation (`JPEG`, `PNG`, `WebP`, and `PDF` for private seller docs). Public vs private R2 bucket separation (`300s` signed URLs + `AuditLog`).
- **Webhooks:** Raw-body `HMAC-SHA256` verification (`X-Razorpay-Signature`) and Svix `HMAC-SHA256` (`svix-id`/`svix-timestamp`/`svix-signature`) using `crypto.timingSafeEqual`.
- **Logging & Sentry:** Pino redacts tokens, passwords, webhook signatures, and signed URLs; Sentry wrapper scrubs secrets before reporting.

## 3. Known Limitations & Pre-Production Checklist
- No formal third-party penetration test has been performed yet.
- Remaining high/moderate npm advisories (`@apollo/server`, `react-router-dom`, `zod`) are documented in [SECURITY.md](file:///d:/petshop/docs/SECURITY.md) with scheduled upgrades.
- Future RBAC refinement: split `ROLE_MANAGE` from `TAX_MANAGE` and `SHIPPING_MANAGE` for finer least-privilege separation.
