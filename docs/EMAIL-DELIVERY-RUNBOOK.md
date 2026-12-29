# PetShop 2.0 — Email Delivery Runbook

## 1. Bounce & Complaint Handling
- `email.bounced` updates `NotificationDelivery.status` to `BOUNCED` and prevents overwriting to `DELIVERED`.
- `email.complained` updates `NotificationDelivery.status` to `COMPLAINED` and automatically sets `marketingOptIn=false`, `promotional=false`, and `unsubscribedAt=now()` on `NotificationPreference`.

## 2. Dead-Lettered Deliveries & Recovery
- Query failed/dead-lettered rows: `SELECT id, "notificationId", "lastErrorCode", error, "deadLetteredAt" FROM "NotificationDelivery" WHERE status = 'DEAD_LETTERED' ORDER BY "createdAt" DESC;`.
- Permanent failures (`RESEND_401`, `RESEND_422`) require fixing the API key or invalid recipient before re-dispatching; transient failures (`RESEND_429`, `RESEND_5xx`, `RESEND_TIMEOUT`) retry automatically up to 3 attempts with exponential backoff + jitter.

## 3. Credential Rotation
- Generate a new Resend API key or webhook signing secret in Resend Dashboard, update `RESEND_API_KEY` / `RESEND_WEBHOOK_SECRET` in Render secrets, restart/redeploy the API, and revoke the old credential.
