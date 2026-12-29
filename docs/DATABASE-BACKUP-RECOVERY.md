# PetShop 2.0 — Database Backup & Recovery Procedure

## 1. Backup Policy & Targets

| Environment | Backup Mechanism | Frequency | Retention | Target RPO | Target RTO |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Staging (Neon Free/Launch)** | Neon WAL history + manual branch snapshots + `pg_dump` before migrations | Pre-migration + daily | 24h (Free) / 7 days (Launch) | `<= 24 hours` (Free) / `<= 15 min` (Launch PITR) | `<= 30 minutes` |
| **Production (Neon Launch/Scale)** | Continuous Neon WAL PITR + daily logical `pg_dump -Fc` | Continuous WAL + daily dump | 7–30 days | `<= 15 minutes` | `<= 30 minutes` |

## 2. Neon Branch / PITR Recovery Procedure

1. **Do not** run destructive operations on the live primary branch.
2. In the Neon Console, create a **recovery branch** from the target timestamp or LSN prior to the incident (`Branches -> Create Branch -> Time travel`).
3. Connect to the recovery branch using its temporary `DIRECT_URL` and verify row counts, recent `Order` / `Payment` / `InventoryTransaction` records, and `prisma migrate status`.
4. Either promote/swap the recovery branch connection string in Render secrets or export affected records via `pg_dump`/`pg_restore` into the primary database.

## 3. Logical `pg_dump` / `pg_restore` Verification Commands

```bash
# Create compressed logical backup using DIRECT_URL
pg_dump -Fc --no-owner --no-privileges "$DIRECT_URL" -f petshop_backup_$(date +%Y%m%d_%H%M%S).dump

# Restore into an isolated verification database
pg_restore --no-owner --no-privileges -d "$ISOLATED_VERIFY_DIRECT_URL" petshop_backup_YYYYMMDD_HHMMSS.dump
```

## 4. Verification Status

- **Local Isolated Restore Verified:** Tested on local PostgreSQL 16 (`petshop_backup_verify`) with all 7 Prisma migrations applied via `prisma migrate deploy` and reference/catalog parity verified (`roles: 4`, `categories: 10`, `brands: 8`).
- **Neon Staging Backup/Restore:** **Not yet executed** — awaiting Neon staging project provisioning and `pg_dump`/`pg_restore` verification against the live Neon branch.
- **Provider Limitations:** Neon Free tier limits branch/PITR history to 24 hours and compute auto-suspends after inactivity; production requires Neon Launch or higher for 7+ day PITR retention.
