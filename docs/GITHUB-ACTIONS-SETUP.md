# PetShop 2.0 — GitHub Actions & Environments Setup

## 1. Branch Protection (`main`)
Configure in GitHub **Settings -> Branches -> Add rule (`main`)**:
- Require a pull request before merging (at least 1 approval).
- Require status checks to pass before merging:
  - `Typecheck, Lint & Build`
  - `API Unit & Integration Tests`
  - `Frontend Unit Tests`
  - `Playwright E2E & Accessibility`
  - `Dependency & Vulnerability Audit`
  - `Secret & Static Security Scan`
- Restrict direct pushes to `main`.

## 2. GitHub Environments
Create two environments in **Settings -> Environments**:
1. **`staging`**: No required reviewers; holds staging-only secrets.
2. **`production`**: Enable **Required reviewers** (explicit manual approval gate) and restrict deployment branches to `main`.

## 3. Required Environment Secrets (Workflow-Used)

Configure **separately** in `staging` and `production` environments (never share secrets between environments, and never expose secrets to untrusted fork PRs):

| Secret Name | Environment | Used By |
| :--- | :--- | :--- |
| `DIRECT_URL` | `staging`, `production` | `prisma migrate deploy` against Neon direct TLS endpoint |
| `RENDER_STAGING_DEPLOY_HOOK` | `staging` | Triggers Render staging backend deploy |
| `RENDER_PRODUCTION_DEPLOY_HOOK` | `production` | Triggers Render production backend deploy |
| `VERCEL_TOKEN` | `staging`, `production` | Vercel CLI authentication |
| `VERCEL_ORG_ID` | `staging`, `production` | Vercel team/org identifier |
| `VERCEL_PROJECT_ID` | `staging`, `production` | Vercel project identifier |

*(Runtime secrets such as `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `COOKIE_DOMAIN`, `R2_*`, `RESEND_API_KEY`, and `SENTRY_DSN` are configured directly in Render/Vercel environment settings.)*
