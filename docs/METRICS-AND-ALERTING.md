# PetShop 2.0 — Metrics and Alerting

## 1. Low-Cardinality Metrics ([metrics.service.ts](file:///d:/petshop/apps/api/src/modules/monitoring/metrics.service.ts))
- Uses a bounded 500-sample ring buffer (`p50`, `p95`, `p99`) and low-cardinality counters (`payment.failures`, `webhook.failures`, `email.failures`, `storage.failures`, `security.auth_anomalies`, `security.rate_limit_hits`). Never uses user IDs, order IDs, or emails as labels.

## 2. Alert Deduplication & Cooldowns ([alerting.service.ts](file:///d:/petshop/apps/api/src/modules/monitoring/alerting.service.ts))
- `raiseAlert` deduplicates by `dedupeKey` within `cooldownMinutes` (default `15m`), incrementing `occurrences` rather than creating duplicate rows.
- Supports `OPEN` → `ACKNOWLEDGED` (`AUDIT_LOG_READ`) → `RESOLVED` (`ROLE_MANAGE`).
- Never triggers email notifications for `EMAIL` category alerts to prevent infinite alert loops.
