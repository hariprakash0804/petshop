# PetShop 2.0 — Operations Handbook

## 1. Telemetry Distinction
- **In-Memory Metrics (`metricsService`):** Fast low-cardinality `p50`/`p95`/`p99` HTTP & DB latencies and error counters; resets on process restart.
- **Persisted Operational Events & Alerts (`OperationalEvent`, `OperationalAlert`):** Stored in PostgreSQL with `dedupeKey` cooldown deduplication and `OPEN` → `ACKNOWLEDGED` → `RESOLVED` workflow on `/admin/operations`.
- **Audit Logs (`AuditLog`):** Append-only security & business accountability trail.
- **External Monitoring:** Sentry (`SENTRY_DSN`) and external uptime probes on `/health` & `/ready` are ready for configuration once hosted (no external uptime service is active yet).

## 2. Health, Recovery & Runbooks
- `GET /health` (liveness) & `GET /ready` (PostgreSQL `SELECT 1` readiness, `200`/`503`).
- Full incident response procedures and disaster recovery targets (`RPO <= 15m`, `RTO <= 30m` on Neon Launch PITR) are detailed in [OPERATIONAL-RUNBOOKS.md](file:///d:/petshop/docs/OPERATIONAL-RUNBOOKS.md) and [DISASTER-RECOVERY-PLAN.md](file:///d:/petshop/docs/DISASTER-RECOVERY-PLAN.md).
