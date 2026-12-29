# PetShop 2.0 — Observability Architecture

## 1. Pillars Implemented
- **Structured Logging:** Pino JSON logs (`service`, `environment`, `version`, `requestId`) with expanded redaction ([logger.ts](file:///d:/petshop/apps/api/src/utils/logger.ts)).
- **Health & Readiness:** `GET /health` (liveness) and `GET /ready` (PostgreSQL `SELECT 1` + timing, 200/503) in [app.ts](file:///d:/petshop/apps/api/src/app.ts).
- **Performance Metrics:** Bounded in-memory collector ([metrics.service.ts](file:///d:/petshop/apps/api/src/modules/monitoring/metrics.service.ts)) tracking `p50`/`p95`/`p99` HTTP latency, error rate, DB latency, and slow GraphQL ops.
- **Error Tracking:** Safe Sentry wrapper ([sentry.ts](file:///d:/petshop/apps/api/src/modules/monitoring/sentry.ts)) + React [ErrorBoundary.tsx](file:///d:/petshop/apps/web/src/components/common/ErrorBoundary.tsx).
- **Alerting & Recovery:** PostgreSQL-backed `OperationalAlert` / `OperationalEvent` ([alerting.service.ts](file:///d:/petshop/apps/api/src/modules/monitoring/alerting.service.ts)) and `FOR UPDATE SKIP LOCKED` email recovery worker ([email-recovery.worker.ts](file:///d:/petshop/apps/api/src/modules/notifications/email-recovery.worker.ts)).
- **Operations Dashboard:** `/admin/operations` ([AdminOperationsMonitorPage.tsx](file:///d:/petshop/apps/web/src/pages/admin/AdminOperationsMonitorPage.tsx)), guarded by `PermissionKey.AUDIT_LOG_READ`.
