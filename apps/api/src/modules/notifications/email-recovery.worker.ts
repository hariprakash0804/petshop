import crypto from 'crypto';
import { prisma } from '../../database/prisma';
import { env } from '../../config/env';
import { logger } from '../../utils/logger';
import {
  EmailDeliveryError,
  EmailProvider,
  emailProvider,
} from './email.service';
import { alertingService } from '../monitoring/alerting.service';

interface ClaimedDeliveryRow {
  id: string;
  notificationId: string;
  attempts: number;
  idempotencyKey: string | null;
  title: string;
  message: string;
  email: string;
}

let workerTimer: NodeJS.Timeout | null = null;
const DEFAULT_LEASE_MS = 120_000;

function computeRecoveryBackoffMs(attempt: number): number {
  const base = Math.min(300_000, 5_000 * Math.pow(2, attempt - 1));
  const jitter = Math.floor(Math.random() * 1000);
  return base + jitter;
}

export async function runEmailRecoverySweep(
  provider: EmailProvider = emailProvider,
  maxAttempts = 3,
  leaseMs = DEFAULT_LEASE_MS,
): Promise<{ claimed: number; recovered: number; deadLettered: number }> {
  const claimToken = crypto.randomUUID();
  const claimExpiresAt = new Date(Date.now() + leaseMs);

  // Atomically select + persist lease claim before releasing DB transaction lock.
  // Also reclaims expired PROCESSING leases left behind by crashed workers.
  const claimed = await prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<ClaimedDeliveryRow[]>`
      SELECT
        nd.id,
        nd."notificationId",
        nd.attempts,
        nd."idempotencyKey",
        n.title,
        n.message,
        u.email
      FROM "NotificationDelivery" nd
      INNER JOIN "Notification" n ON n.id = nd."notificationId"
      INNER JOIN "User" u ON u.id = n."userId"
      WHERE nd.channel = 'EMAIL'
        AND (
          (nd.status = 'FAILED' AND (nd."nextRetryAt" IS NULL OR nd."nextRetryAt" <= NOW()))
          OR (nd.status = 'PROCESSING' AND nd."claimExpiresAt" IS NOT NULL AND nd."claimExpiresAt" <= NOW())
        )
      ORDER BY nd."createdAt" ASC
      FOR UPDATE OF nd SKIP LOCKED
      LIMIT 10
    `;

    if (rows.length > 0) {
      await tx.notificationDelivery.updateMany({
        where: { id: { in: rows.map((r) => r.id) } },
        data: {
          status: 'PROCESSING',
          claimToken,
          claimExpiresAt,
        },
      });
    }

    return rows;
  });

  let recovered = 0;
  let deadLettered = 0;

  // Execute external provider calls outside DB transactions, fenced by claimToken.
  for (const row of claimed) {
    const nextAttempt = row.attempts + 1;
    try {
      const res = await provider.send({
        to: row.email,
        subject: row.title,
        text: row.message,
        idempotencyKey: row.idempotencyKey ?? undefined,
      });

      const updated = await prisma.notificationDelivery.updateMany({
        where: { id: row.id, claimToken },
        data: {
          status: res.status,
          attempts: nextAttempt,
          providerMessageId: res.providerMessageId,
          sentAt: new Date(),
          nextRetryAt: null,
          claimToken: null,
          claimExpiresAt: null,
          error: null,
          lastErrorCode: null,
        },
      });
      if (updated.count > 0) {
        recovered += 1;
      }
    } catch (err) {
      const classified =
        err instanceof EmailDeliveryError
          ? err
          : new EmailDeliveryError(
              err instanceof Error ? err.message : 'Email recovery failed',
              true,
              'EMAIL_RECOVERY_ERROR',
            );

      const shouldDeadLetter = !classified.retryable || nextAttempt >= maxAttempts;
      const backoffMs = computeRecoveryBackoffMs(nextAttempt);

      const updated = await prisma.notificationDelivery.updateMany({
        where: { id: row.id, claimToken },
        data: {
          status: shouldDeadLetter ? 'DEAD_LETTERED' : 'FAILED',
          attempts: nextAttempt,
          lastErrorCode: classified.errorCode,
          error: classified.message,
          claimToken: null,
          claimExpiresAt: null,
          nextRetryAt: shouldDeadLetter ? null : new Date(Date.now() + backoffMs),
          ...(shouldDeadLetter ? { deadLetteredAt: new Date() } : {}),
        },
      });

      if (updated.count > 0 && shouldDeadLetter) {
        deadLettered += 1;
        await alertingService.raiseAlert({
          dedupeKey: 'email-dead-letter-spike',
          category: 'EMAIL',
          severity: 'HIGH',
          title: 'Email delivery dead-lettered',
          message: `Delivery ${row.id} dead-lettered after ${nextAttempt} attempts (${classified.errorCode}).`,
        });
      }
    }
  }

  return { claimed: claimed.length, recovered, deadLettered };
}

export function startEmailRecoveryWorker(): void {
  if (workerTimer || env.NODE_ENV === 'test') return;
  workerTimer = setInterval(() => {
    void runEmailRecoverySweep().catch((err) => {
      logger.error({ err }, 'Scheduled email recovery sweep failed');
    });
  }, env.EMAIL_RECOVERY_INTERVAL_MS);
  workerTimer.unref();
}

export function stopEmailRecoveryWorker(): void {
  if (workerTimer) {
    clearInterval(workerTimer);
    workerTimer = null;
  }
}
