# PetShop 2.0 — Infrastructure Decisions & Cost Estimate

## 1. Provider Comparison Matrix

| Component | Recommended | Alternative Evaluated | Why Recommended Fits PetShop 2.0 | Free-Tier Limits & Key Constraints |
| :--- | :--- | :--- | :--- | :--- |
| **Frontend Hosting** | **Vercel (Hobby → Pro)** | Cloudflare Pages | Zero-config Vite React 18 SPA builds, automatic PR previews, built-in HTTPS/CDN, and `vercel.json` rewrites for `/graphql` same-site proxying. | Hobby: 100 GB bandwidth/mo, non-commercial restriction; commercial launch requires Pro ($20/user/mo). |
| **Backend Hosting** | **Render (Web Service)** | Railway / Fly.io | Native Node.js 20 support, zero-Docker setup from Windows, `/ready` health checks, auto-TLS, simple env management. | Free tier spins down after 15 min inactivity (500–750 hrs/mo); production requires Starter ($7/mo) to avoid cold starts. |
| **Managed PostgreSQL** | **Neon (Serverless PG 16)** | Supabase | Native PostgreSQL 16, built-in PgBouncer pooling, instant database branching for PR/staging, TLS by default. | Free: 0.5 GB storage, 191.9 compute hrs/mo, 7-day PITR history on paid plans (Launch ~$19/mo). |
| **Image / Object Storage + CDN** | **Cloudflare R2** | Supabase Storage / AWS S3 | S3-compatible API (`@aws-sdk/client-s3`), **zero egress fees**, global Cloudflare CDN, private/public bucket separation. | Free: 10 GB storage/mo, 1M Class A writes, 10M Class B reads; **requires credit card on file** to activate R2. |
| **Redis (Conditional)** | **Upstash Redis** (defer until >1 instance) | Render Key-Value | Serverless REST/TLS Redis; only needed once API scales beyond 1 instance for shared rate limiting & SSE fan-out. | Free: 256 MB storage, 500k commands/day; not needed for initial single-instance launch. |
| **Email Delivery** | **Resend** | Brevo (Sendinblue) | Clean TypeScript SDK/REST API, straightforward SPF/DKIM/DMARC setup, simple template/idempotency integration. | Free: 3,000 emails/mo (100/day). Paid Pro starts at $20/mo (50k emails). Brevo offers 300/day free as backup. |
| **Monitoring & Logs** | **Sentry (Free) + Better Stack / Render Logs** | Logtail + UptimeRobot | Captures React + Express/Apollo stack traces with source maps while Pino JSON logs stream to stdout with redaction. | Sentry Developer Free: 5k errors/mo; Better Stack Free: 3-day log retention (upgradeable for 30+ days). |
| **CI/CD** | **GitHub Actions** | — | Native to `github.com/hariprakash0804/petshop`, supports PostgreSQL service containers for Jest + Playwright E2E and environment approval gates. | Free for public repos; 2,000 Linux minutes/mo on private repos. |

## 2. Operating Cost Estimates (USD/Month, Estimates Subject to Provider Pricing)

> **Important:** Free tiers are suitable for **staging and initial validation only**. Do not treat free tiers as permanent or sufficient for commercial production traffic.

| Stage | Configuration | Estimated Monthly Cost | Notes |
| :--- | :--- | ---: | :--- |
| **Development / Staging** | Vercel Hobby + Render Free + Neon Free + Cloudflare R2 Free + Resend Free + Sentry Free + GitHub Actions Free | **$0 / mo** | Render Free sleeps on idle; Vercel Hobby is non-commercial. R2 requires a payment card on file despite $0 usage under 10 GB. |
| **Minimal Commercial Production** | Vercel Pro ($20) + Render Starter ($7, always-on) + Neon Launch (~$19, automated backups/PITR) + Cloudflare R2 Free/Usage (~$0–$2) + Resend Free/Pro ($0–$20) + Sentry Free | **~$46 – $68 / mo** | Eliminates cold starts, satisfies Vercel commercial terms, and enables reliable PostgreSQL backups. |
| **Growth / Scaled Traffic** (50k+ MAU, multi-instance) | Vercel Pro ($20+) + Render Standard (2x $25 = $50) + Neon Scale (~$69) + Upstash Redis ($10) + R2 ($5–$15) + Resend Pro ($20) + Sentry Team ($26) + Better Stack ($25) | **~$225 – $250 / mo** | Adds horizontal API redundancy, shared Redis rate limiting, extended log retention, and higher DB IOPS. |

## 3. Services Requiring Payment Details During Registration
- **Cloudflare R2:** Requires a credit/debit card or PayPal on file even when usage stays within the 10 GB free tier.
- **Vercel Pro / Render Paid / Neon Launch:** Require billing setup before upgrading from hobby/free tiers for commercial or always-on production workloads.
- **Razorpay (Phase 9.6):** Requires Indian business KYC, bank account, and compliance verification before live INR keys are issued.

## 4. Key Deployment Risks
1. **Free-Tier Cold Starts:** Render Free sleeps after 15 minutes of inactivity, causing 30–50s first-request latency and failed webhook/health checks in production.
2. **Vercel Hobby Commercial Restriction:** Launching a live revenue-generating e-commerce store on Vercel Hobby violates Vercel's Terms of Service.
3. **Ephemeral Filesystem Loss:** Running `LocalDiskStorageProvider` on Render will permanently lose uploaded product/pet images on every deploy.
4. **Live-Pet Regulatory Gate:** Tamil Nadu Animal Welfare Board / Indian wildlife and breeder compliance rules require legal sign-off before enabling live-pet listings publicly.

## 5. Phase 9.2 Domain & Database Pooling Decisions
- **Custom Subdomains:** Approved `staging.petshop.in` / `api-staging.petshop.in` and `petshop.in` / `api.petshop.in` so `SameSite=Strict` cookies operate cleanly across frontend and API subdomains.
- **Neon Direct vs Pooled URLs:** Configured `directUrl = env("DIRECT_URL")` in `apps/api/prisma/schema.prisma` so runtime queries use Neon's PgBouncer pool (`DATABASE_URL`) while `prisma migrate deploy` uses direct TLS connections (`DIRECT_URL`).
