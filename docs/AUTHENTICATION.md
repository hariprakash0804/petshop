# PetShop 2.0 — Authentication & Authorization

## Token Architecture
- **Access Token**: Short-lived JWT (`JWT_ACCESS_EXPIRES_IN`, default `15m`), signed with `JWT_ACCESS_SECRET` (`issuer: petshop-api`, `audience: petshop-web`). Sent in `Authorization: Bearer <token>`.
- **Refresh Token**: Cryptographically random 32-byte opaque token stored as a `SHA-256` hash (`tokenHash`) in the `RefreshToken` table. Delivered exclusively via `HttpOnly` cookie (`petshop_refresh_token`).

## Refresh Token Rotation & Reuse Detection
1. Every login/register starts a new `familyId`.
2. Calling `refreshToken` atomically marks the current token `revokedAt = now`, `revokedReason = 'ROTATED'`, and issues a new token in the same `familyId`.
3. Concurrent refresh requests are guarded by `updateMany({ where: { id, revokedAt: null } })`; if `count === 0`, the family is revoked immediately.
4. Presenting an already-revoked token triggers **reuse detection**, revoking all active tokens in the `familyId` and writing a `REFRESH_TOKEN_REUSE_DETECTED` entry to `AuditLog`.

## Password Reset & Email Verification
- Tokens are generated with `crypto.randomBytes(32)` and stored as `SHA-256` hashes with explicit expiration (`1h` for password reset, `24h` for email verification).
- Completing `resetPassword` or `changePassword` revokes all active `RefreshToken` sessions for the user.
- Email delivery uses the `EmailProvider` abstraction (`DevLogEmailProvider` in local dev/test).

## Role-Based Access Control (RBAC)
- Roles: `CUSTOMER`, `ADMIN`, `SUPER_ADMIN`.
- Authorization is enforced in backend resolvers/services via `requireAuth`, `requireRole`, `requirePermission`, and `assertCanManageRole`.
- `ADMIN` users cannot assign or modify `SUPER_ADMIN` privileges.
