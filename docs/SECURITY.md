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
