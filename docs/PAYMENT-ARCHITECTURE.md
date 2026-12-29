# PetShop 2.0 — Payment Architecture

## 1. Overview
PetShop 2.0 supports **Cash on Delivery (COD)**, **StripeStubAdapter** (legacy/test stub), **MockPaymentProvider** (deterministic automated tests), and **RazorpayPaymentProvider** (INR online payments via UPI, cards, and netbanking).

## 2. Core Components
- **Gateway Abstraction ([razorpay.provider.ts](file:///d:/petshop/apps/api/src/modules/payments/razorpay.provider.ts)):** Defines `GatewayProvider` (`createOrder`, `fetchPayment`, `verifyCheckoutSignature`, `verifyWebhookSignature`, `createRefund`, `fetchRefund`) and `toIntegerPaise`.
- **Payment Service ([payment.service.ts](file:///d:/petshop/apps/api/src/modules/payments/payment.service.ts)):** Orchestrates server-side Razorpay order creation, HMAC-SHA256 verification, webhook state transitions, partial/full refunds, and admin reconciliation.
- **Webhook Route ([webhook.routes.ts](file:///d:/petshop/apps/api/src/modules/payments/webhook.routes.ts)):** `POST /api/webhooks/razorpay` mounted with `express.raw()` before `express.json()` so raw request bytes are preserved for signature verification.
- **Database Models ([schema.prisma](file:///d:/petshop/apps/api/prisma/schema.prisma)):** `Payment` (`currency`, `amountPaise`, `providerOrderId`, `providerPaymentId`, `refundedAmount`), `PaymentTransaction` (append-only state history), and `PaymentWebhookEvent` (`eventId @unique` deduplication).
- **Seller Payout Isolation:** Seller commissions remain governed by order delivery/settlement rules and are never unlocked merely by payment authorization.
