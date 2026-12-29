# PetShop 2.0 — Payment Webhooks Guide

Official Razorpay Webhooks Documentation: https://razorpay.com/docs/webhooks/

## 1. Endpoint & Raw Body Verification
- **Endpoint:** `POST /api/webhooks/razorpay`
- **Raw Body Preservation:** Mounted in `apps/api/src/app.ts` with `express.raw({ type: 'application/json', limit: '1mb' })` prior to `express.json()`.
- **Signature Verification:** Validates `X-Razorpay-Signature` against the raw `Buffer` using `HMAC-SHA256(rawBody, RAZORPAY_WEBHOOK_SECRET)` with `crypto.timingSafeEqual` before parsing JSON or touching database state.

## 2. Deduplication & Supported Events
- Event IDs (`X-Razorpay-Event-Id` or `payload.id`) are recorded in `PaymentWebhookEvent` (`eventId @unique`) inside a Prisma transaction so retries/duplicates are safely ignored.
- Supported events: `payment.authorized`, `payment.captured`, `order.paid`, `payment.failed`, `refund.processed`, and `refund.failed`.
- `payment.authorized` transitions `Payment` to `AUTHORIZED` without marking `Order` confirmed; only verified capture (`payment.captured` / `order.paid` / verified checkout signature) transitions `Payment` to `PAID` and `Order` to `CONFIRMED`.
