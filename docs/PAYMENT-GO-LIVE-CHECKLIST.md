# PetShop 2.0 — Payment Go-Live Checklist

Do **not** enable `RAZORPAY_ENVIRONMENT=live` until every item below is verified:

- [ ] Razorpay merchant account KYC, bank settlement, and website compliance review approved.
- [ ] Live API keys (`rzp_live_*`) and separate production `RAZORPAY_WEBHOOK_SECRET` stored in Render production secrets (never in Git or `VITE_*`).
- [ ] Webhook endpoint `https://api.petshop.in/api/webhooks/razorpay` registered in Razorpay Live Dashboard for `payment.authorized`, `payment.captured`, `payment.failed`, `order.paid`, `refund.processed`, and `refund.failed`.
- [ ] Sandbox end-to-end test payment, failed payment retry, partial refund, and webhook deduplication verified in staging (`api-staging.petshop.in`).
- [ ] `adminPaymentReconciliation` confirms zero `AMOUNT_MISMATCH` or `AUTHORIZED_NOT_CAPTURED` anomalies.
- [ ] Monitoring alerts configured for webhook `401`/`500` responses and failed payment spikes.
