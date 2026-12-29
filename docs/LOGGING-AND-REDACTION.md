# PetShop 2.0 — Logging and Redaction

## 1. Pino Configuration ([logger.ts](file:///d:/petshop/apps/api/src/utils/logger.ts))
- Emits structured JSON in `staging`/`production` with base metadata (`service: "petshop-api"`, `environment`, `version`) and `X-Request-Id` correlation.
- Redacts `req.headers.authorization`, `req.headers.cookie`, `req.headers["x-csrf-token"]`, `req.headers["x-razorpay-signature"]`, `req.headers["svix-signature"]`, passwords, JWTs, API keys, `razorpaySignature`, `signedUrl`, `fileUrl`, and `documentUrl`.
