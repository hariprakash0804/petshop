# PetShop 2.0 — Payment Reconciliation Guide

## 1. Reconciliation Query (`adminPaymentReconciliation`)
Authorized administrators (`ANALYTICS_READ`) can run `adminPaymentReconciliation` to cross-check `Order`, `Payment`, `PaymentTransaction`, and `PaymentWebhookEvent` records.

## 2. Checks Performed
- **Amount Parity:** Compares `toIntegerPaise(Order.grandTotal)` vs `Payment.amountPaise`.
- **Currency Validation:** Flags any `RAZORPAY` payment whose currency is not `INR`.
- **Uncaptured Order State:** Flags `AUTHORIZED` payments where the order is already `CONFIRMED`.
- **Audit Trail Completeness:** Flags payments missing `PaymentTransaction` history.

## 3. Refund Handling (`adminRefundPayment`)
- Requires `ORDER_MANAGE` permission.
- Validates `PAID` or `PARTIALLY_REFUNDED` status and enforces `requestedPaise <= (amountPaise - refundedAmountPaise)`.
- Persists `refundedAmount`, transitions status (`PARTIALLY_REFUNDED` or `REFUNDED`), and writes an immutable `AuditLog` (`PAYMENT_REFUNDED`).

## 4. Gateway-Verified Reconciliation & Refund Idempotency
- Passing `verifyWithGateway: true` to `adminPaymentReconciliation` fetches live Razorpay payment details (`gateway.fetchPayment`) and compares remote amount, currency, and `captured` status against internal `Payment` records (requires sandbox/live Razorpay credentials).
- `adminRefundPayment` accepts `idempotencyKey` and persists processed keys in `Payment.metadata.refundIdempotencyKeys` atomically so repeated admin calls do not trigger duplicate provider refunds.
