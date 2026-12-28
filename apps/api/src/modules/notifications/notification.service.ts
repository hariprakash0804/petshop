import { EventEmitter } from 'events';
import { Prisma } from '@prisma/client';
import { prisma } from '../../database/prisma';
import { AppError } from '../../common/errors';
import { emailProvider } from './email.service';

export const notificationBus = new EventEmitter();
notificationBus.setMaxListeners(200);

const MANDATORY_TYPES = new Set([
  'SECURITY',
  'ACCOUNT_SECURITY',
  'ORDER_CONFIRMATION',
  'PASSWORD_RESET',
]);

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
    const allowInApp = isMandatory || (prefs ? prefs.inAppEnabled : true);
    const allowEmail =
      Boolean(params.sendEmail) &&
      (isMandatory || (prefs ? prefs.emailEnabled : true));

    if (!allowInApp && !allowEmail) {
      return null;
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
          ],
        },
      },
    });

    notificationBus.emit(`notification:${params.userId}`, {
      id: notification.id,
      type: notification.type,
      title: notification.title,
      message: notification.message,
      createdAt: notification.createdAt.toISOString(),
    });

    if (allowEmail && params.userEmail) {
      await emailProvider.send({
        to: params.userEmail,
        subject: params.title,
        text: params.message,
        idempotencyKey: params.idempotencyKey ? `email_${params.idempotencyKey}` : undefined,
      });
    }

    return notification;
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
      emailEnabled?: boolean;
      inAppEnabled?: boolean;
    },
  ) {
    return prisma.notificationPreference.upsert({
      where: { userId },
      update: {
        ...(input.orderUpdates !== undefined ? { orderUpdates: input.orderUpdates } : {}),
        ...(input.promotional !== undefined ? { promotional: input.promotional } : {}),
        ...(input.emailEnabled !== undefined ? { emailEnabled: input.emailEnabled } : {}),
        ...(input.inAppEnabled !== undefined ? { inAppEnabled: input.inAppEnabled } : {}),
        // securityAlerts stays true (mandatory security notifications cannot be silently disabled)
        securityAlerts: true,
      },
      create: {
        userId,
        orderUpdates: input.orderUpdates ?? true,
        promotional: input.promotional ?? true,
        emailEnabled: input.emailEnabled ?? true,
        inAppEnabled: input.inAppEnabled ?? true,
        securityAlerts: true,
      },
    });
  }
}

export const notificationService = new NotificationService();
