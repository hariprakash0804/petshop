import { Prisma } from '@prisma/client';
import { PermissionKey } from '@petshop/shared';
import { prisma } from '../../database/prisma';
import { AppError } from '../../common/errors';
import { AuthUser, requirePermission } from '../../common/rbac';
import { logger } from '../../utils/logger';

export type AlertSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM';

export class AlertingService {
  async recordEvent(params: {
    category: string;
    severity: AlertSeverity;
    eventType: string;
    message: string;
    metadata?: Record<string, unknown>;
  }) {
    return prisma.operationalEvent.create({
      data: {
        category: params.category,
        severity: params.severity,
        eventType: params.eventType,
        message: params.message,
        metadata: (params.metadata ?? {}) as Prisma.InputJsonValue,
      },
    });
  }

  async raiseAlert(params: {
    dedupeKey: string;
    category: string;
    severity: AlertSeverity;
    title: string;
    message: string;
    metadata?: Record<string, unknown>;
    cooldownMinutes?: number;
  }) {
    const now = new Date();
    const cooldownMs = (params.cooldownMinutes ?? 15) * 60 * 1000;
    const cooldownUntil = new Date(now.getTime() + cooldownMs);

    const existing = await prisma.operationalAlert.findFirst({
      where: {
        dedupeKey: params.dedupeKey,
        status: { in: ['OPEN', 'ACKNOWLEDGED'] },
        cooldownUntil: { gt: now },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (existing) {
      return prisma.operationalAlert.update({
        where: { id: existing.id },
        data: {
          occurrences: { increment: 1 },
          message: params.message,
        },
      });
    }

    const created = await prisma.operationalAlert.create({
      data: {
        dedupeKey: params.dedupeKey,
        category: params.category,
        severity: params.severity,
        title: params.title,
        message: params.message,
        metadata: (params.metadata ?? {}) as Prisma.InputJsonValue,
        status: 'OPEN',
        cooldownUntil,
      },
    });

    logger.warn(
      {
        alertId: created.id,
        category: created.category,
        severity: created.severity,
        dedupeKey: created.dedupeKey,
      },
      `Operational alert raised: ${created.title}`,
    );

    return created;
  }

  async listAlerts(actor: AuthUser, args: { status?: string; page?: number; pageSize?: number }) {
    requirePermission(actor, PermissionKey.AUDIT_LOG_READ);
    const page = Math.max(1, args.page ?? 1);
    const pageSize = Math.min(50, Math.max(1, args.pageSize ?? 20));
    const where: Prisma.OperationalAlertWhereInput = args.status ? { status: args.status } : {};

    const [items, total] = await Promise.all([
      prisma.operationalAlert.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.operationalAlert.count({ where }),
    ]);

    return {
      items: items.map((a) => ({
        ...a,
        cooldownUntil: a.cooldownUntil.toISOString(),
        acknowledgedAt: a.acknowledgedAt ? a.acknowledgedAt.toISOString() : null,
        resolvedAt: a.resolvedAt ? a.resolvedAt.toISOString() : null,
        createdAt: a.createdAt.toISOString(),
        updatedAt: a.updatedAt.toISOString(),
      })),
      total,
      page,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  async acknowledgeAlert(actor: AuthUser, alertId: string) {
    requirePermission(actor, PermissionKey.AUDIT_LOG_READ);
    const existing = await prisma.operationalAlert.findUnique({ where: { id: alertId } });
    if (!existing) throw new AppError('Operational alert not found', 'NOT_FOUND');

    return prisma.operationalAlert.update({
      where: { id: alertId },
      data: {
        status: existing.status === 'RESOLVED' ? 'RESOLVED' : 'ACKNOWLEDGED',
        acknowledgedBy: actor.id,
        acknowledgedAt: existing.acknowledgedAt ?? new Date(),
      },
    });
  }

  async resolveAlert(actor: AuthUser, alertId: string) {
    requirePermission(actor, PermissionKey.ROLE_MANAGE);
    const existing = await prisma.operationalAlert.findUnique({ where: { id: alertId } });
    if (!existing) throw new AppError('Operational alert not found', 'NOT_FOUND');

    return prisma.operationalAlert.update({
      where: { id: alertId },
      data: {
        status: 'RESOLVED',
        resolvedBy: actor.id,
        resolvedAt: new Date(),
      },
    });
  }
}

export const alertingService = new AlertingService();
