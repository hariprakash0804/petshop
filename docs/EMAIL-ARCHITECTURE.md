# PetShop 2.0 — Email Architecture

## 1. Provider Abstraction ([email.service.ts](file:///d:/petshop/apps/api/src/modules/notifications/email.service.ts))
- **`DevLogEmailProvider` (`EMAIL_PROVIDER=devlog`):** Default for local development and automated tests; logs sanitized metadata and records in-memory `sentMessages` without external network calls.
- **`ResendEmailProvider` (`EMAIL_PROVIDER=resend`):** Production/staging adapter using the official `resend` Node.js SDK with request timeouts (`10s`), error classification (`EmailDeliveryError.retryable`), and `providerMessageId` tracking.

## 2. Delivery Lifecycle (`NotificationDelivery`)
- `QUEUED` → `ACCEPTED` (provider accepted with `providerMessageId`) → `DELIVERED` (confirmed via Resend webhook)
- Failure states: `FAILED` (scheduled retry with bounded exponential backoff + jitter), `DEAD_LETTERED` (after `maxAttempts = 3` or permanent 4xx errors), `DELAYED`, `BOUNCED`, `COMPLAINED`, and `SUPPRESSED`.

## 3. Preference & Consent Enforcement ([notification.service.ts](file:///d:/petshop/apps/api/src/modules/notifications/notification.service.ts))
- Essential security and transactional events (`SECURITY`, `ACCOUNT_SECURITY`, `ORDER_CONFIRMATION`, `PASSWORD_RESET`, `EMAIL_VERIFICATION`) cannot be silently disabled.
- Promotional/marketing emails require explicit opt-in (`promotional === true && marketingOptIn === true && !unsubscribedAt`).
