# PetShop 2.0 — Deployment & Release Operations

## 1. Approved Architecture & Domains (Not Yet Provisioned)
- **Staging:** Frontend `https://staging.petshop.in` (Vercel) • API `https://api-staging.petshop.in` (Render) • DB Neon `staging` branch • Cookie `.petshop.in` (`SameSite=Strict`, `Secure`).
- **Production:** Frontend `https://petshop.in` (Vercel) • API `https://api.petshop.in` (Render) • DB Neon `main` branch • Storage Cloudflare R2 (`petshop-public-media`, `petshop-private-docs`) • Email Resend • Errors Sentry.

## 2. GitHub Actions Workflows
- [ci.yml](file:///d:/petshop/.github/workflows/ci.yml): Runs on PRs & pushes to `main` (build, typecheck, lint, API Jest + PG 16, Vitest, Playwright).
- [security.yml](file:///d:/petshop/.github/workflows/security.yml): Runs on PRs, pushes to `main`, and weekly cron (`npm audit --omit=dev --audit-level=critical`, dependency review, Gitleaks, static scan).
- [deploy-staging.yml](file:///d:/petshop/.github/workflows/deploy-staging.yml): Runs after `CI` succeeds on `main` (or manual dispatch), applies `prisma migrate deploy` over `DIRECT_URL`, triggers Render + Vercel staging deploys, and polls `/ready`.
- [deploy-production.yml](file:///d:/petshop/.github/workflows/deploy-production.yml): Manual `workflow_dispatch` (`confirm_release=DEPLOY_PRODUCTION`) + GitHub `production` environment reviewer approval gate.

> **Status:** All workflows are YAML-validated locally; remote GitHub Actions execution and live Vercel/Render/Neon/R2/Resend provisioning have **not** been executed yet.
