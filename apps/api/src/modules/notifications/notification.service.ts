import { EventEmitter } from 'events';
import { Prisma } from '@prisma/client';
import { prisma } from '../../database/prisma';
import { AppError } from '../../common/errors';
import { logger } from '../../utils/logger';
import {
  EmailDeliveryError,
  EmailProvider,
  EmailTemplateName,
  emailProvider,
  renderEmailTemplate,
} from './email.service';

export const notificationBus = new EventEmitter();
notificationBus.setMaxListeners(200);

const MANDATORY_TYPES = new Set([
  'SECURITY',
  'ACCOUNT_SECURITY',
  'ORDER_CONFIRMATION',
  'PASSWORD_RESET',
  'EMAIL_VERIFICATION',
]);

const MARKETING_TYPES = new Set(['PROMOTIONAL', 'MARKETING', 'NEWSLETTER']);

function computeBackoffMs(attempt: number): number {
  const base = Math.min(30_000, 200 * Math.pow(2, attempt - 1));
  const jitter = Math.floor(Math.random() * 100);
  return base + jitter;
}

export class NotificationService {
  async dispatch(params: {
    userId: string;
    type: string;
    title: string;
    message: string;
    linkUrl?: string;
    idempotencyKey?: string;
    sendEmail?: boolean;
    userEmail?: string;
    template?: EmailTemplateName;
    templateVars?: Record<string, string>;
    provider?: EmailProvider;
    maxAttempts?: number;
    retryDelayMsOverride?: number;
  }) {
    if (params.idempotencyKey) {
      const existingDelivery = await prisma.notificationDelivery.findUnique({
        where: { idempotencyKey: params.idempotencyKey },
      });
      if (existingDelivery) {
        return null;
      }
    }

    const prefs = await prisma.notificationPreference.findUnique({
      where: { userId: params.userId },
    });

    const isMandatory = MANDATORY_TYPES.has(params.type);
    const isMarketing = MARKETING_TYPES.has(params.type);

    const allowInApp = isMandatory || (prefs ? prefs.inAppEnabled : true);
    let allowEmail =
      Boolean(params.sendEmail) &&
      (isMandatory || (prefs ? prefs.emailEnabled : true));

    if (isMarketing) {
      const optedIn = Boolean(prefs?.promotional && prefs?.marketingOptIn && !prefs?.unsubscribedAt);
      allowEmail = Boolean(params.sendEmail) && allowEmail && optedIn;
    }

    if (!allowInApp && !allowEmail) {
      return null;
    }

    const emailIdempotencyKey = params.idempotencyKey ? `email_${params.idempotencyKey}` : undefined;
    if (emailIdempotencyKey) {
      const existingEmailDelivery = await prisma.notificationDelivery.findUnique({
        where: { idempotencyKey: emailIdempotencyKey },
      });
      if (existingEmailDelivery) {
        allowEmail = false;
      }
    }

    const notification = await prisma.notification.create({
      data: {
        userId: params.userId,
        type: params.type,
        title: params.title,
        message: params.message,
        linkUrl: params.linkUrl ?? null,
        deliveries: {
          create: [
            ...(allowInApp
              ? [
                  {
                    channel: 'IN_APP',
                    status: 'SENT',
                    attempts: 1,
                    idempotencyKey: params.idempotencyKey,
                    sentAt: new Date(),
                  },
                ]
              : []),
            ...(allowEmail && params.userEmail
              ? [
                  {
                    channel: 'EMAIL',
                    status: 'QUEUED',
                    attempts: 0,
                    idempotencyKey: emailIdempotencyKey,
                  },
                ]
              : []),
          ],
        },
      },
      include: { deliveries: true },
    });

    if (allowInApp) {
      notificationBus.emit(`notification:${params.userId}`, {
        id: notification.id,
        type: notification.type,
        title: notification.title,
        message: notification.message,
        createdAt: notification.createdAt.toISOString(),
      });
    }

    const emailDelivery = notification.deliveries.find((d) => d.channel === 'EMAIL');
    if (allowEmail && params.userEmail && emailDelivery) {
      const provider = params.provider ?? emailProvider;
      const rendered = params.template
        ? renderEmailTemplate(params.template, params.templateVars ?? {})
        : { subject: params.title, text: params.message, html: undefined };

      const maxAttempts = params.maxAttempts ?? 3;
      let lastError: EmailDeliveryError | null = null;

      for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
        try {
          const result = await provider.send({
            to: params.userEmail,
            subject: rendered.subject,
            text: rendered.text,
            html: rendered.html,
            template: params.template,
            idempotencyKey: emailIdempotencyKey,
          });

          await prisma.notificationDelivery.update({
            where: { id: emailDelivery.id },
            data: {
              status: result.status,
              attempts: attempt,
              providerMessageId: result.providerMessageId,
              sentAt: new Date(),
              nextRetryAt: null,
              error: null,
              lastErrorCode: null,
            },
          });
          lastError = null;
          break;
        } catch (err) {
          const classified =
            err instanceof EmailDeliveryError
              ? err
              : new EmailDeliveryError(
                  err instanceof Error ? err.message : 'Email send error',
                  true,
                  'EMAIL_UNKNOWN',
                );
          lastError = classified;

          const shouldDeadLetter = !classified.retryable || attempt >= maxAttempts;
          const backoffMs = params.retryDelayMsOverride ?? computeBackoffMs(attempt);

          await prisma.notificationDelivery.update({
            where: { id: emailDelivery.id },
            data: {
              status: shouldDeadLetter ? 'DEAD_LETTERED' : 'FAILED',
              attempts: attempt,
              lastErrorCode: classified.errorCode,
              error: classified.message,
              nextRetryAt: shouldDeadLetter ? null : new Date(Date.now() + backoffMs),
              ...(shouldDeadLetter ? { deadLetteredAt: new Date() } : {}),
            },
          });

          if (shouldDeadLetter) {
            logger.error(
              { deliveryId: emailDelivery.id, attempts: attempt, errorCode: classified.errorCode },
              'Email delivery dead-lettered',
            );
            break;
          }

          if (backoffMs > 0) {
            await new Promise((r) => setTimeout(r, Math.min(backoffMs, 50)));
          }
        }
      }

      if (lastError) {
        // Delivery record has been persisted as DEAD_LETTERED; do not crash caller transactions
      }
    }

    return notification;
  }

  async handleResendWebhookEvent(params: {
    eventId: string;
    eventType: string;
    payload: Record<string, unknown>;
  }) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.emailWebhookEvent.findUnique({
        where: { eventId: params.eventId },
      });
      if (existing) {
        return { duplicate: true, updated: false };
      }

      const data = params.payload.data as { email_id?: string } | undefined;
      const providerMessageId =
        typeof data?.email_id === 'string' ? data.email_id : undefined;

      await tx.emailWebhookEvent.create({
        data: {
          provider: 'RESEND',
          eventId: params.eventId,
          eventType: params.eventType,
          providerMessageId: providerMessageId ?? null,
          payload: params.payload as Prisma.InputJsonValue,
        },
      });

      if (!providerMessageId) {
        return { duplicate: false, updated: false };
      }

      const delivery = await tx.notificationDelivery.findUnique({
        where: { providerMessageId },
        include: { notification: true },
      });
      if (!delivery) {
        return { duplicate: false, updated: false };
      }

      const statusMap: Record<string, string> = {
        'email.sent': 'ACCEPTED',
        'email.delivered': 'DELIVERED',
        'email.delivery_delayed': 'DELAYED',
        'email.bounced': 'BOUNCED',
        'email.complained': 'COMPLAINED',
        'email.failed': 'FAILED',
        'email.rejected': 'FAILED',
      };

      const nextStatus = statusMap[params.eventType];
      if (!nextStatus) {
        return { duplicate: false, updated: false };
      }

      // Never overwrite BOUNCED or COMPLAINED back to DELIVERED
      if (
        (delivery.status === 'BOUNCED' || delivery.status === 'COMPLAINED') &&
        nextStatus === 'DELIVERED'
      ) {
        return { duplicate: false, updated: false };
      }

      await tx.notificationDelivery.update({
        where: { id: delivery.id },
        data: {
          status: nextStatus,
          ...(nextStatus === 'DELIVERED' ? { deliveredAt: new Date() } : {}),
        },
      });

      if (params.eventType === 'email.complained' || params.eventType === 'email.bounced') {
        await tx.notificationPreference.upsert({
          where: { userId: delivery.notification.userId },
          update: {
            ...(params.eventType === 'email.complained'
              ? { promotional: false, marketingOptIn: false, unsubscribedAt: new Date() }
              : {}),
          },
          create: {
            userId: delivery.notification.userId,
            promotional: false,
            marketingOptIn: false,
            ...(params.eventType === 'email.complained' ? { unsubscribedAt: new Date() } : {}),
          },
        });
      }

      return { duplicate: false, updated: true };
    });
  }

  async listMyNotifications(
    userId: string,
    args: { type?: string; page?: number; pageSize?: number },
  ) {
    const page = Math.max(1, args.page ?? 1);
    const pageSize = Math.min(50, Math.max(1, args.pageSize ?? 20));
    const where: Prisma.NotificationWhereInput = {
      userId,
      ...(args.type ? { type: args.type } : {}),
    };

    const [items, total, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.notification.count({ where }),
      prisma.notification.count({ where: { userId, readAt: null } }),
    ]);

    return {
      items: items.map((n) => ({
        ...n,
        readAt: n.readAt ? n.readAt.toISOString() : null,
        createdAt: n.createdAt.toISOString(),
      })),
      total,
      unreadCount,
      page,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  async getUnreadCount(userId: string): Promise<number> {
    return prisma.notification.count({
      where: { userId, readAt: null },
    });
  }

  async markRead(userId: string, notificationId: string) {
    const existing = await prisma.notification.findUnique({ where: { id: notificationId } });
    if (!existing || existing.userId !== userId) {
      throw new AppError('Notification not found', 'NOT_FOUND');
    }

    const updated = await prisma.notification.update({
      where: { id: notificationId },
      data: { readAt: existing.readAt ?? new Date() },
    });
    return {
      ...updated,
      readAt: updated.readAt ? updated.readAt.toISOString() : null,
      createdAt: updated.createdAt.toISOString(),
    };
  }

  async markAllRead(userId: string): Promise<boolean> {
    await prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
    return true;
  }

  async deleteNotification(userId: string, notificationId: string): Promise<boolean> {
    const deleted = await prisma.notification.deleteMany({
      where: { id: notificationId, userId },
    });
    if (deleted.count === 0) {
      throw new AppError('Notification not found', 'NOT_FOUND');
    }
    return true;
  }

  async getPreferences(userId: string) {
    return prisma.notificationPreference.upsert({
      where: { userId },
      update: {},
      create: { userId },
    });
  }

  async updatePreferences(
    userId: string,
    input: {
      orderUpdates?: boolean;
      promotional?: boolean;
      marketingOptIn?: boolean;
      emailEnabled?: boolean;
      inAppEnabled?: boolean;
    },
  ) {
    return prisma.notificationPreference.upsert({
      where: { userId },
      update: {
        ...(input.orderUpdates !== undefined ? { orderUpdates: input.orderUpdates } : {}),
        ...(input.promotional !== undefined ? { promotional: input.promotional } : {}),
        ...(input.marketingOptIn !== undefined
          ? {
              marketingOptIn: input.marketingOptIn,
              unsubscribedAt: input.marketingOptIn ? null : new Date(),
            }
          : {}),
        ...(input.emailEnabled !== undefined ? { emailEnabled: input.emailEnabled } : {}),
        ...(input.inAppEnabled !== undefined ? { inAppEnabled: input.inAppEnabled } : {}),
        // securityAlerts stays true (mandatory security notifications cannot be silently disabled)
        securityAlerts: true,
      },
      create: {
        userId,
        orderUpdates: input.orderUpdates ?? true,
        promotional: input.promotional ?? true,
        marketingOptIn: input.marketingOptIn ?? false,
        emailEnabled: input.emailEnabled ?? true,
        inAppEnabled: input.inAppEnabled ?? true,
        securityAlerts: true,
      },
    });
  }

  async unsubscribeMarketing(userId: string) {
    return prisma.notificationPreference.upsert({
      where: { userId },
      update: { promotional: false, marketingOptIn: false, unsubscribedAt: new Date() },
      create: { userId, promotional: false, marketingOptIn: false, unsubscribedAt: new Date() },
    });
  }
}

export const notificationService = new NotificationService();
