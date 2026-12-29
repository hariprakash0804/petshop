# PetShop 2.0 — Sentry Error Tracking Integration

## 1. Configuration
- `SENTRY_DSN` (optional; local dev/tests run cleanly with `SENTRY_DSN` unset) and `SENTRY_TRACES_SAMPLE_RATE` (`0.1` default).
- [sentry.ts](file:///d:/petshop/apps/api/src/modules/monitoring/sentry.ts) deduplicates repeated exception instances, scrubs Bearer tokens, Razorpay keys, and Resend/Svix secrets, and isolates Sentry failures from request handling.
- [ErrorBoundary.tsx](file:///d:/petshop/apps/web/src/components/common/ErrorBoundary.tsx) catches unhandled React rendering errors and provides a safe reload UI.
