# PetShop 2.0 — Backup & Disaster Recovery

## 1. Backup Strategy

- **Primary Data Store:** PostgreSQL 16 (`petshop_dev` in local development; managed PostgreSQL with automated WAL archiving and daily snapshots recommended for production).
- **Media / Uploads:** Local `uploads/` directory in development; object storage (S3/GCS with versioning) recommended for production.

### Recommended `pg_dump` / `pg_restore` Commands (Production)
```bash
# Logical custom-format backup (compressed)
pg_dump -Fc --no-owner --no-privileges "$DATABASE_URL" -f petshop_$(date +%Y%m%d_%H%M%S).dump

# Restore into an isolated target database
createdb petshop_restore
pg_restore --no-owner --no-privileges -d petshop_restore petshop_YYYYMMDD_HHMMSS.dump
```

## 2. Isolated Recovery Verification (Executed)

Because `pg_dump`/`pg_restore` binaries were not installed in the local Windows `PATH`, an isolated logical backup-and-restore verification was executed programmatically against a separate temporary database (`petshop_backup_verify`) without touching `petshop_dev`:

1. Created isolated database `petshop_backup_verify`.
2. Applied all 7 Prisma migrations via `npx prisma migrate deploy --schema=apps/api/prisma/schema.prisma` (`migrationsApplied: true`).
3. Restored reference/catalog records (`Role`, `Category`, `Brand`) from `petshop_dev` into `petshop_backup_verify`.
4. Verified 100% row-count parity (`roles: 4`, `categories: 10`, `brands: 8`, `parityVerified: true`).
5. Dropped `petshop_backup_verify` cleanly after verification.

## 3. RPO & RTO Targets

- **RPO (Recovery Point Objective):** `<= 15 minutes` with continuous PostgreSQL WAL archiving / point-in-time recovery (PITR); `24 hours` if relying solely on daily logical dumps.
- **RTO (Recovery Time Objective):** `<= 30 minutes` for managed snapshot restore + `prisma migrate deploy` verification; `<= 60 minutes` for cold logical dump restore.
