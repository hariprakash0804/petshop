# PetShop 2.0 — CI/CD Pipeline Architecture

## 1. Workflow Overview

| Workflow | File | Triggers | Purpose |
| :--- | :--- | :--- | :--- |
| **CI** | `.github/workflows/ci.yml` | PRs & pushes to `main` | Build (`shared -> api -> web`), `typecheck`, `lint`, API Jest tests (PG 16 service), Vitest web tests, Playwright E2E + a11y |
| **Security** | `.github/workflows/security.yml` | PRs & pushes to `main`, weekly cron | `npm audit --omit=dev --audit-level=critical`, PR dependency review, Gitleaks secret scan, unsafe-pattern check |
| **Deploy Staging** | `.github/workflows/deploy-staging.yml` | Successful CI on `main`, manual dispatch | Direct Neon staging migrations, Render staging backend hook, Vercel staging frontend deploy, `/ready` + GraphQL smoke test |
| **Deploy Production** | `.github/workflows/deploy-production.yml` | Manual dispatch + `production` approval gate | `main`-only release, required reviewer approval, Neon production migrations, Render + Vercel production deploy, smoke test, SHA summary |

## 2. Deployment & Migration Safety
- **Concurrency Locks:** `deploy-staging` and `deploy-production` use `cancel-in-progress: false` so migrations and deployments never overlap.
- **Migration Safety:** Uses `prisma migrate deploy` over `DIRECT_URL` followed by `prisma migrate status` (never `migrate reset` or `db push`).
- **Least Privilege:** Workflows declare `permissions: { contents: read }` (plus `security-events: write` / `pull-requests: read` only in `security.yml`).

## 3. Rollback Procedure
1. **Frontend (Vercel):** Instant rollback to the previous production deployment in Vercel Dashboard (`Deployments -> Instant Rollback`).
2. **Backend (Render):** Roll back to the previous verified commit/deploy in Render Dashboard (`Events -> Rollback`).
3. **Database (Neon):** Never run destructive down-migrations on live data; use backward-compatible additive migrations or restore from a Neon PITR recovery branch if data corruption occurred.
