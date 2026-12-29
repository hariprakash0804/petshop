# PetShop 2.0 — Email & Notification Operations

## 1. Architecture & Preferences
- **Providers:** `DevLogEmailProvider` (`EMAIL_PROVIDER=devlog`, dev/test default) and `ResendEmailProvider` (`EMAIL_PROVIDER=resend`, 23 HTML+text templates).
- **Preferences:** Essential security/order emails cannot be silently disabled; marketing emails require `promotional && marketingOptIn && !unsubscribedAt`. `email.complained` webhooks automatically revoke marketing consent.

## 2. Delivery States & Persistent Recovery Worker
- **States:** `QUEUED` → `ACCEPTED` → `DELIVERED` (via `/api/webhooks/resend` Svix verification) or `DELAYED` / `BOUNCED` / `COMPLAINED` / `FAILED` / `DEAD_LETTERED`.
- **Recovery Worker ([email-recovery.worker.ts](file:///d:/petshop/apps/api/src/modules/notifications/email-recovery.worker.ts)):** Claims overdue `FAILED` or expired `PROCESSING` leases (`claimExpiresAt <= NOW()`) atomically via `FOR UPDATE OF nd SKIP LOCKED LIMIT 10`, persists `claimToken` + `claimExpiresAt` before releasing locks, calls Resend outside the DB transaction, fences updates with `where: { id, claimToken }`, and dead-letters after 3 attempts or permanent 4xx errors.
- **Residual Uncertainty:** If a worker crashes *after* `provider.send` succeeds on Resend's side but *before* the DB `updateMany` commits, the `idempotencyKey` passed to Resend's SDK prevents duplicate email delivery during the next lease recovery sweep.
