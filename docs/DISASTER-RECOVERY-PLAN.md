# PetShop 2.0 — Disaster Recovery Plan & Checklist

## 1. Recovery Objectives
- **Backup Frequency:** Continuous Neon WAL PITR + daily logical `pg_dump -Fc` (production Launch/Scale plan).
- **Retention:** 7–30 days (Neon Launch/Scale) + 30-day off-site dump retention.
- **RPO:** `<= 15 minutes` (with Neon Launch PITR).
- **RTO:** `<= 30 minutes` (Neon branch recovery + Render env switch).

## 2. Recovery Verification Status
- **Locally Tested:** Isolated PostgreSQL 16 restore (`petshop_backup_verify`, `7/7` migrations + catalog parity).
- **Not Yet Externally Tested:** Neon PITR branch restore and Cloudflare R2 object versioning restore have **not** been tested on live provider accounts yet.

## 3. Disaster Recovery Checklist
- [ ] Verify Neon PITR enabled on production branch (`petshop-production`).
- [ ] Verify `pg_dump -Fc` scheduled off-site backup job.
- [ ] Store encrypted copy of Render/Vercel env config in team password vault.
- [ ] Test quarterly restore into an isolated Neon branch and verify `prisma migrate status`.
