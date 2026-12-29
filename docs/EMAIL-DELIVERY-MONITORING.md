# PetShop 2.0 — Email Delivery Monitoring & Recovery

## 1. Persistent Recovery Worker ([email-recovery.worker.ts](file:///d:/petshop/apps/api/src/modules/notifications/email-recovery.worker.ts))
- Runs every `EMAIL_RECOVERY_INTERVAL_MS` (default `60000 ms`, disabled in `NODE_ENV=test`) on single-instance Render deployments.
- Uses PostgreSQL `FOR UPDATE OF nd SKIP LOCKED LIMIT 10` inside `prisma.$transaction` so concurrent workers cannot claim the same overdue `FAILED` delivery.
- Bounded to `maxAttempts = 3` with exponential backoff + jitter; permanent failures (`401`/`422`) or exhausted retries transition to `DEAD_LETTERED` and raise a deduplicated `OperationalAlert`.
