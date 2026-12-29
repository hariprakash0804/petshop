# PetShop 2.0 — Security Controls

## Implemented Safeguards
- **Password Hashing**: `bcrypt` with cost factor 12; constant-time dummy hash comparison on login for non-existent emails to prevent timing-based account enumeration.
- **Token Storage**: Raw refresh, password reset, and email verification tokens are never stored in PostgreSQL — only `SHA-256` hashes.
- **Cookie Security**: `HttpOnly`, `SameSite=Strict` (production) / `Lax` (dev), `Secure` controlled by `COOKIE_SECURE`.
- **CSRF Protection**: Origin header verification (`assertCsrfOrigin`) on cookie-authenticated mutations (`refreshToken`, `logout`).
- **HTTP Hardening**: `helmet` security headers, strict `cors` origin (`CLIENT_URL`), JSON body limit (`2mb`), and `express-rate-limit`.
- **Input Validation**: All auth inputs validated with shared Zod schemas (`@petshop/shared`).
- **Log Redaction**: Pino redacts `authorization`, `cookie`, `password`, `passwordHash`, `accessToken`, `refreshToken`, `resetToken`, and `tokenHash`.
- **Production Error Masking**: Stack traces and internal details are stripped in `NODE_ENV=production`, and GraphQL introspection is disabled.


## Phase 8 Security Hardening Additions
- **GraphQL Query Limits**: `createQueryComplexityRule` enforces max depth (8) and max field count (150) on all GraphQL operations.
- **File Upload Magic-Byte Verification**: `validateImageFile` inspects JPEG (`FF D8 FF`), PNG (`89 50 4E 47`), and WebP (`RIFF...WEBP`) signatures in addition to MIME type and 5 MB size cap.
- **Static Upload Headers**: `/uploads` serves with `X-Content-Type-Options: nosniff` and `Content-Security-Policy: default-src 'none'`.
- **XSS Sanitization**: `sanitizePlainText` strips HTML/script tags from user-generated reviews and chat messages.
- **Concurrent Payout Guard**: `CommissionService.releaseSellerPayout` verifies `updateMany({ where: { payoutId: null } })` affected count matches expected commissions inside `prisma.$transaction`.
- **Production Secret Guard**: `env.ts` aborts startup if `NODE_ENV=production` is paired with default JWT secrets.


---

## Phase 8.1 Security & Observability Hardening

### 1. XSS & Input Sanitization
- Replaced regex-only HTML stripping in `apps/api/src/utils/sanitize.ts` with a character-level state-machine parser (`stripTagsStateMachine`) run iteratively to a fixed point alongside Unicode NFC normalization, C0/DEL control-character removal, and `<script>`/`<style>` block removal.
- Added `sanitizeSafeUrl` using the standard `URL` parser to restrict links and image URLs to `http:`, `https:`, or single-slash relative paths (`/products/...`), rejecting `javascript:`, `vbscript:`, `data:`, and protocol-relative `//` URLs.
- Applied sanitization across user-controlled inputs in `review.service.ts`, `messaging.service.ts`, `support.service.ts`, `banner.service.ts`, `account.service.ts`, and `seller.service.ts`.

### 2. Observability & Redaction
- Added `X-Request-Id` correlation ID middleware in `apps/api/src/app.ts` with structured Pino request completion logs (`requestId`, `method`, `path`, `statusCode`, `durationMs`).
- Added `GET /ready` endpoint verifying live PostgreSQL connectivity (`SELECT 1`), returning `200` when connected and `503` when disconnected.
- Extended `apps/api/src/utils/logger.ts` Pino redaction paths to mask `req.headers.authorization`, `req.headers.cookie`, `req.headers["x-csrf-token"]`, `*.password`, `*.passwordHash`, `*.accessToken`, `*.refreshToken`, `*.resetToken`, `*.tokenHash`, and `*.secret`.

### 3. Dependency & Static Security Scan Results
- `npm audit --omit=dev`: 15 vulnerabilities (2 moderate, 12 high, 1 critical: `tar` via `@mapbox/node-pre-gyp` install-time dep in `bcrypt@5.x`, `@apollo/server <=5.4.0`, `@graphql-tools/utils`, `react-router`, `zod`, `uuid`, `prisma` CLI transitive deps).
- `npm audit` (all workspaces including dev): 23 vulnerabilities (5 moderate, 14 high, 4 critical, adding dev-only `vitest`/`tinypool`/`esbuild`/`parse5`/`jsdom`).
- Static source scan (`apps/`, `packages/` excluding `node_modules`/`dist`/`tests`): 0 matches for `dangerouslySetInnerHTML`, `eval(`, `new Function(`, AWS keys, Stripe live keys, or private key headers.
- Note: Upgrading `@apollo/server`, `react-router-dom`, `bcrypt`, `zod`, and `vitest` requires major/breaking version bumps and regression testing; tracked for scheduled dependency maintenance rather than blind auto-upgrades.

### 4. Critical `tar` Resolution & Exploitability Assessment (Updated)
- **Resolved Critical Blocker:** Upgraded `bcrypt` from `^5.1.1` to `^6.0.0` in `apps/api/package.json` (which replaces `@mapbox/node-pre-gyp` with `node-gyp-build`, removing `tar <=8.0.1` completely). Re-running `npm audit --omit=dev` confirms **0 critical vulnerabilities** (`12` total: `10` high, `2` moderate), and all `12/12` API Jest test suites (`42/42` tests) pass.
- **Remaining 12 Production Advisories — Exploitability & Mitigations:**
  - `deepmerge-ts`, `effect` (via `prisma`/`@prisma/config` CLI): CLI/build-time only; not executed in runtime HTTP/GraphQL request paths.
  - `@apollo/server <=5.4.0` (XS-Search bypass) & `uuid <11.1.1`: API requires `POST /graphql` with JSON `Content-Type` and strict CORS origin (`CLIENT_URL`) + CSRF/Origin checks; upgrade to `@apollo/server@5.x` scheduled in Phase 9.
  - `@graphql-tools/utils` (`mergeDeep` prototype pollution): Schema stitching is static at server boot from trusted local `typeDefs`; no untrusted schema merging occurs at runtime.
  - `react-router` / `react-router-dom` (`6.x` open redirect / SSR hydration / ReDoS): App runs as a client-side SPA (no SSR `deserializeErrors()`), and all navigation paths are static internal routes; upgrade to `react-router-dom@7.x` scheduled with regression testing.
  - `zod <4.6.6` (memory exhaustion on oversized collections): Mitigated in deployment by Express `2mb` JSON body limit, GraphQL query complexity/depth limits (`MAX_QUERY_DEPTH=8`, `MAX_FIELD_COUNT=150`), and bounded `.max()` array/string limits on Zod schemas; upgrade to `zod@4.x` scheduled in Phase 9.

### 5. Phase 9.2 Production Configuration Hardening
- Added `staging` to `NODE_ENV` validation in `apps/api/src/config/env.ts` with strict `superRefine` checks for `staging` and `production`:
  - Requires `>= 32` character distinct `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` (rejects dev/placeholder strings).
  - Enforces `https://` `CLIENT_URL`, `COOKIE_SECURE=true`, and TLS-enabled (`sslmode=require`) `DATABASE_URL` + `DIRECT_URL` (rejecting `localhost` and `postgres:postgres`).
- Configured explicit `ALLOWED_ORIGINS` CORS allowlist and `assertCsrfOrigin` Origin/Referer verification for `.petshop.in` custom domains (`staging.petshop.in` / `api-staging.petshop.in`, `petshop.in` / `api.petshop.in`).
- Disabled GraphQL introspection and masked error stack traces in both `staging` and `production`.

### 6. Phase 9.5 CI/CD Security Controls
- `.github/workflows/security.yml` enforces `npm audit --omit=dev --audit-level=critical` (blocks critical production advisories), PR `dependency-review-action`, Gitleaks secret scanning, and static unsafe-pattern checks.
- Staging and production secrets are isolated in GitHub Environment scopes (`staging`, `production` with required reviewers) and are never available to untrusted fork pull requests.
