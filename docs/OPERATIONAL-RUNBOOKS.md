# PetShop 2.0 — Operational Incident Runbooks

All runbooks follow: **Symptoms → Severity → Diagnostics → Safe Recovery → Data Integrity → Escalation → Post-Incident Verification**.

1. **API Outage (`CRITICAL`):** `/health` fails or 5xx spike → check Render logs (`X-Request-Id`), verify `env.ts` startup validation → restart/rollback Render deploy → confirm `/health` & `/ready` `200`.
2. **Database Outage / Connection Exhaustion (`CRITICAL`):** `/ready` returns `503` → check Neon Console compute & active connections → verify `connection_limit=10` & `pgbouncer=true` → restart Render service if pool wedged.
3. **Payment Webhook Failure (`HIGH`):** `webhook.failures` spike or `401` on `/api/webhooks/razorpay` → verify `RAZORPAY_WEBHOOK_SECRET` matches Razorpay Dashboard → replay failed webhooks from Razorpay Dashboard after fix → run `adminPaymentReconciliation`.
4. **Payment Reconciliation Discrepancy (`CRITICAL`):** `adminPaymentReconciliation` flags `AMOUNT_MISMATCH` or `AUTHORIZED_NOT_CAPTURED` → do **not** manually edit ledger rows; inspect `PaymentTransaction` & Razorpay Dashboard → escalate to Finance/Engineering lead.
5. **Resend Outage / Notification Backlog (`HIGH`):** `failedEmails` / `deadLetteredEmails` rising → inspect `NotificationDelivery.lastErrorCode` → wait for `runEmailRecoverySweep` backoff or rotate `RESEND_API_KEY` → trigger manual sweep from `/admin/operations`.
6. **R2 Storage Outage (`HIGH`):** `storage.failures` spike → check Cloudflare R2 status & API token permissions → verify `LocalDisk` is not accidentally enabled in prod; products remain intact (no orphaned DB writes).
7. **Accidental Deployment Failure (`HIGH`):** Smoke test `/ready` fails → roll back Render & Vercel to last green SHA; avoid destructive DB rollbacks.
8. **Secret Rotation (`HIGH`):** Rotate leaked JWT/Razorpay/Resend/R2 secret in Render secrets, redeploy API, and revoke old key in provider console.
9. **Backup Restoration (`CRITICAL`):** Create isolated Neon PITR recovery branch, verify `prisma migrate status` and row counts before promoting (see [DISASTER-RECOVERY-PLAN.md](file:///d:/petshop/docs/DISASTER-RECOVERY-PLAN.md)).
