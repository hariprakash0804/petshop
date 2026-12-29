# PetShop 2.0 — Payment & Financial Operations

## 1. Payment Lifecycle & Security
- **COD (`CodPaymentAdapter`):** Enforces order eligibility; remains active as the safe default (`PAYMENT_PROVIDER=cod`).
- **Razorpay (`RazorpayPaymentProvider`):** Server-side order creation (`createRazorpayOrder`), integer paise conversion (`INR`), constant-time `HMAC-SHA256(providerOrderId + "|" + razorpayPaymentId)` checkout verification (`verifyRazorpayPayment`), and raw-body `X-Razorpay-Signature` webhooks (`POST /api/webhooks/razorpay`) deduplicated atomically via `PaymentWebhookEvent`.
- **Refunds & Reconciliation:** `adminRefundPayment` enforces captured status, remaining refundable paise, and persistent `refundIdempotencyKeys`; `adminPaymentReconciliation(verifyWithGateway)` compares orders, payments, transactions, and optional live gateway status.

## 2. Safe Troubleshooting Procedures
- **Never** manually edit `Payment`, `Order`, or `SellerCommission` rows in PostgreSQL.
- **Customer paid, order still `PENDING`:** Check `PaymentWebhookEvent` and `PaymentTransaction`; replay the webhook from Razorpay Dashboard or run `adminPaymentReconciliation(verifyWithGateway: true)` once credentials are active.
- **Duplicate webhook:** `PaymentWebhookEvent.eventId @unique` safely ignores duplicates.
- **Amount mismatch / refund failure:** Inspect `Payment.amountPaise` vs `Order.grandTotal` and `AuditLog`, escalate to Finance/Engineering before issuing a manual credit note (`issueCreditNote`).
