# PetShop 2.0 — Payment Monitoring

## 1. Tracked Signals
- Pending/processing/authorized payment counts, `payment.failures`, `webhook.failures`, signature verification failures (`PAYMENT_SIGNATURE_FAILED`), amount/currency mismatches, and reconciliation anomalies (`adminPaymentReconciliation`).
- Monitoring and reconciliation are strictly read-only and never auto-mutate financial ledger rows.
