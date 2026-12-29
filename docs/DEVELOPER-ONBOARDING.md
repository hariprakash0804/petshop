# PetShop 2.0 — Developer Onboarding Guide

## 1. Prerequisites
- **Node.js:** `>= 20.0.0` (tested on `v20.15.1`)
- **npm:** `>= 10.0.0` (tested on `10.8.2`; uses npm workspaces)
- **PostgreSQL:** PostgreSQL 16 (local installation or `docker compose up -d` via [docker-compose.yml](file:///d:/petshop/docker-compose.yml))

## 2. Initial Local Setup
```bash
# Clone and install
git clone https://github.com/hariprakash0804/petshop.git
cd petshop
npm install

# Configure environment
cp .env.example .env

# Build shared package (required before running API/Web)
npm run build --workspace=@petshop/shared

# Generate Prisma client & apply all 12 migrations
npx prisma generate --schema=apps/api/prisma/schema.prisma
npx prisma migrate deploy --schema=apps/api/prisma/schema.prisma

# Seed local development/demo data (blocked when NODE_ENV=production)
npm run db:seed
```

## 3. Running & Testing Commands (Verified from `package.json`)
| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Starts API (`:4000`) and Vite Web (`:5173`) concurrently |
| `npm run build` | Builds `@petshop/shared` → `@petshop/api` → `@petshop/web` |
| `npm run typecheck` | Runs `tsc --noEmit` across all 3 workspaces |
| `npm run lint` | Runs ESLint across `apps/*/src` and `packages/*/src` |
| `npm run format:check` | Checks Prettier formatting |
| `npm run test --workspace=@petshop/api -- --runInBand` | Runs all 17 API Jest suites sequentially against PostgreSQL |
| `npm run test --workspace=@petshop/web` | Runs all 4 Vitest frontend test files |
| `npx playwright test` | Runs Playwright Chromium E2E & accessibility tests |

> **Important:** Always run API Jest tests with `--runInBand` locally to avoid parallel worker connection contention on PostgreSQL. Never run `npm run db:seed` against staging or production databases.

## 4. Common Development Workflows
- **Adding a Shared Zod Schema:** Add schema to `packages/shared/src/schemas/`, export from `packages/shared/src/index.ts`, and run `npm run build --workspace=@petshop/shared`.
- **Adding a Prisma Model & Migration:** Edit `apps/api/prisma/schema.prisma`, generate SQL migration under `apps/api/prisma/migrations/<timestamp>_<name>/migration.sql`, run `npx prisma migrate deploy` and `npx prisma generate`.
- **Adding a GraphQL Operation:** Add typeDefs & resolvers in `apps/api/src/modules/<module>/<name>.graphql.ts` and register them in `apps/api/src/graphql/schema.ts`.
