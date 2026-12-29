# PetShop 2.0 — Deployment Guide (Phase 9.2 Configuration)

> **Note:** This document defines the approved deployment topology and configuration. Provider accounts, DNS records, and live deployments are not provisioned until Phase 9.5+.

## 1. Approved Provider Topology & Target Domains

| Environment | Frontend (Vercel) | Backend API (Render) | Database (Neon) | Cookie Domain |
| :--- | :--- | :--- | :--- | :--- |
| **Staging** | `https://staging.petshop.in` | `https://api-staging.petshop.in` | Neon `staging` branch (`sslmode=require`) | `.petshop.in` (`SameSite=Strict`, `Secure`, `HttpOnly`) |
| **Production** | `https://petshop.in` | `https://api.petshop.in` | Neon `main` branch (`sslmode=require`) | `.petshop.in` (`SameSite=Strict`, `Secure`, `HttpOnly`) |

## 2. Custom-Domain Cookie & CORS Architecture

- Because `staging.petshop.in` / `api-staging.petshop.in` and `petshop.in` / `api.petshop.in` share the registrable domain `petshop.in`, they are **same-site** under browser SameSite rules.
- `COOKIE_DOMAIN=.petshop.in` + `COOKIE_SAME_SITE=strict` + `COOKIE_SECURE=true` allows the `HttpOnly` refresh cookie (`petshop_refresh_token`) to be set by `api.petshop.in` and transmitted securely on `POST /graphql` (`credentials: 'include'`) from `petshop.in` while blocking third-party cross-site requests.
- `cors()` in `apps/api/src/app.ts` validates the `Origin` header against `ALLOWED_ORIGINS` (`CLIENT_URL` + `CORS_ORIGINS`), rejecting all unapproved origins.
- `assertCsrfOrigin()` enforces `Origin` / `Referer` matching against `ALLOWED_ORIGINS` on cookie-authenticated `refreshToken` and `logout` mutations.

## 3. Neon PostgreSQL Connection Configuration

- **Runtime (`DATABASE_URL`):** Use Neon's pooled connection string (`-pooler` hostname) with `?sslmode=require&pgbouncer=true&connection_limit=10`.
- **Migrations (`DIRECT_URL`):** Use Neon's direct (non-pooled) connection string with `?sslmode=require` for `npx prisma migrate deploy --schema=apps/api/prisma/schema.prisma`.
- Never execute `prisma db seed` or `prisma migrate reset` against staging or production.

## 4. Neon Staging Setup & Verification Checklist (Phase 9.3)
- [ ] Provision Neon `petshop-staging` project (PostgreSQL 16).
- [ ] Configure `DATABASE_URL` (pooled) and `DIRECT_URL` (direct) in Render staging secrets.
- [ ] Run `npx prisma migrate deploy --schema=apps/api/prisma/schema.prisma`.
- [ ] Verify `GET https://api-staging.petshop.in/ready` returns `200` (`database: "connected"`).
- [ ] Create and test a Neon recovery branch to validate PITR restoration before production launch.

## 5. Automated CI/CD & Rollback (Phase 9.5)
- Pull requests and `main` merges are validated by `.github/workflows/ci.yml` and `.github/workflows/security.yml`.
- Staging deploys automatically after `CI` succeeds on `main` (`.github/workflows/deploy-staging.yml`).
- Production requires `workflow_dispatch` with `confirm_release=DEPLOY_PRODUCTION` and GitHub `production` environment reviewer approval (`.github/workflows/deploy-production.yml`).
- See [CI-CD.md](file:///d:/petshop/docs/CI-CD.md) and [GITHUB-ACTIONS-SETUP.md](file:///d:/petshop/docs/GITHUB-ACTIONS-SETUP.md) for required secrets and rollback steps.
