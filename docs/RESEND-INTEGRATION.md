# PetShop 2.0 — Resend Integration & DNS Authentication

Official Resend Documentation:
- Domains & DNS (SPF/DKIM): https://resend.com/docs/dashboard/domains/introduction
- Webhooks (Svix): https://resend.com/docs/dashboard/webhooks/introduction

## 1. Domain Verification (SPF, DKIM, DMARC)
1. Add sending domain `petshop.in` (or `mail.petshop.in`) in Resend Dashboard.
2. Publish the Resend-provided **SPF** (`TXT`) and **DKIM** (`TXT`/`CNAME`) DNS records.
3. Publish a **DMARC** policy record at `_dmarc.petshop.in` (start with `v=DMARC1; p=none; rua=mailto:dmarc@petshop.in`, then tighten to `p=quarantine` / `p=reject` after verification).

## 2. Webhook Registration (`POST /api/webhooks/resend`)
1. Register `https://api.petshop.in/api/webhooks/resend` (and `https://api-staging.petshop.in/api/webhooks/resend` for staging) in Resend Dashboard.
2. Subscribe to: `email.sent`, `email.delivered`, `email.delivery_delayed`, `email.bounced`, `email.complained`, and `email.failed`.
3. Store `RESEND_API_KEY` and `RESEND_WEBHOOK_SECRET` (`whsec_*`) in Render environment secrets only.
