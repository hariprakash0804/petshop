# PetShop 2.0 — Razorpay Integration Guide

Official Razorpay Documentation:
- Orders API: https://razorpay.com/docs/api/orders/
- Standard Checkout: https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/
- Payment Signature Verification: https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/#13-verify-payment-signature

## 1. Sandbox Setup
1. Create a Razorpay account and switch the dashboard toggle to **Test Mode**.
2. Generate `rzp_test_*` Key ID and Key Secret (`Settings -> API Keys`).
3. Configure environment variables in Render (`PAYMENT_PROVIDER=razorpay`, `RAZORPAY_ENVIRONMENT=sandbox`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`). Never expose `RAZORPAY_KEY_SECRET` or `RAZORPAY_WEBHOOK_SECRET` in `VITE_*` variables.

## 2. Server-Side Order & Checkout Flow
1. Frontend submits `placeOrder(input: { ..., paymentMethod: RAZORPAY })` — backend pricing engine computes `grandTotal` in INR.
2. Frontend calls `createRazorpayOrder(orderId)` — backend converts `grandTotal` to integer paise (`toIntegerPaise`), creates the Razorpay order (`currency: "INR"`), stores `providerOrderId`, and returns only `{ keyId, providerOrderId, amountPaise, currency, orderId, orderNumber }`.
3. Frontend loads `https://checkout.razorpay.com/v1/checkout.js` and opens Standard Checkout.
4. On payment completion, frontend calls `verifyRazorpayPayment({ orderId, razorpayPaymentId, razorpaySignature })`.
5. Backend retrieves the stored `providerOrderId` from `Payment` (never trusting browser-supplied order IDs) and verifies `HMAC-SHA256(providerOrderId + "|" + razorpayPaymentId, RAZORPAY_KEY_SECRET)` using `crypto.timingSafeEqual`.
