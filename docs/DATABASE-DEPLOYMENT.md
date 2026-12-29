# PetShop 2.0 — Neon PostgreSQL Database Deployment Guide

## 1. Database Architecture

- **Engine:** PostgreSQL 16 (Prisma ORM `6.19.3`).
- **Schema & Migrations:** 7 sequential migrations under `apps/api/prisma/migrations/` (`20261228110651_init` through `20261228122500_add_phase7_engagement`).
- **Connection Strategy (`apps/api/prisma/schema.prisma`):**
  - `url = env("DATABASE_URL")` — Neon PgBouncer-pooled connection for runtime Express/Apollo queries.
  - `directUrl = env("DIRECT_URL")` — Neon direct TLS connection for `prisma migrate deploy` and administrative inspection.
- **Health Checks:** `GET /ready` executes `SELECT 1` via Prisma and returns HTTP `200` (`database: "connected"`) or `503` (`database: "disconnected"`).
- **Graceful Shutdown:** `apps/api/src/main.ts` disconnects Prisma (`prisma.$disconnect()`) on `SIGINT` / `SIGTERM` so pooled connections are released cleanly during Render rolling deployments.

## 2. Neon Staging Provisioning Procedure (Manual Step)

1. Create a dedicated Neon project for staging (e.g. `petshop-staging`, PostgreSQL 16, region closest to Render API, e.g. Singapore `aws-ap-southeast-1` or Mumbai if available on plan).
2. Create a dedicated database `petshop_staging` and a least-privilege application role (separate from local dev `postgres:postgres`).
3. Copy the two connection strings from Neon Console:
   - **Pooled (`DATABASE_URL`):** `postgresql://<role>:<password>@<ep-staging-pooler>.neon.tech/petshop_staging?sslmode=require&pgbouncer=true&connection_limit=10&pool_timeout=15&connect_timeout=10`
   - **Direct (`DIRECT_URL`):** `postgresql://<role>:<password>@<ep-staging>.neon.tech/petshop_staging?sslmode=require&connect_timeout=10`
4. Store both strings in Render staging environment secrets (never in Git).

## 3. Connection Pooling & Performance Settings

- **Single Render Instance (Starter 512MB RAM):** Set `connection_limit=10` on `DATABASE_URL` to avoid exhausting Neon's PgBouncer client slots while supporting concurrent GraphQL queries and DataLoaders.
- **PgBouncer Compatibility:** Append `pgbouncer=true` so Prisma disables prepared-statement caching across transaction-mode pooler connections.
- **Timeouts:** `pool_timeout=15` (seconds waiting for an available Prisma pool slot) and `connect_timeout=10` (seconds for TLS handshake/cold-compute wake).
- **Transactions:** Critical checkout, inventory deduction, refresh-token rotation, and payout release flows run inside `prisma.$transaction(...)` on pooled connections.

## 4. Staging Migration Execution Procedure

Once `DATABASE_URL` and `DIRECT_URL` are configured in the staging environment:

```bash
# 1. Validate schema
npx prisma validate --schema=apps/api/prisma/schema.prisma

# 2. Check current migration state
npx prisma migrate status --schema=apps/api/prisma/schema.prisma

# 3. Apply pending migrations safely (NEVER use migrate reset or db push)
npx prisma migrate deploy --schema=apps/api/prisma/schema.prisma

# 4. Re-verify all 7+ migrations are applied
npx prisma migrate status --schema=apps/api/prisma/schema.prisma
```

- **Seed Protection:** `apps/api/prisma/seed.ts` explicitly exits with code `1` when `NODE_ENV=production`. Never run dev seeds against production data.

## 5. Production Database Readiness (Not Yet Provisioned)

- Create a **separate** Neon project (`petshop-production`) with isolated credentials, TLS enforced (`sslmode=require`), IP allowlisting (paid Neon Scale/Enterprise) where applicable, and automated PITR backups.
- Never share staging credentials, branches, or databases with production.

## 6. Backward-Compatible Migration Practices (CI/CD)
- Always author additive, backward-compatible Prisma migrations (add nullable columns first, backfill, then enforce constraints in a subsequent release) so rolling Render deployments do not fail mid-deploy.
- `deploy-staging.yml` and `deploy-production.yml` serialize migrations via `concurrency.cancel-in-progress: false` and execute `prisma migrate deploy` over `DIRECT_URL` before triggering Render backend deploys.
