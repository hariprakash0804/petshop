import { Prisma, ReviewStatus } from '@prisma/client';
import { PermissionKey } from '@petshop/shared';
import { z } from 'zod';
import { prisma } from '../../database/prisma';
import { AppError } from '../../common/errors';
import { AuthUser, requirePermission } from '../../common/rbac';

const platformSettingsSchema = z.object({
  platformName: z.string().trim().min(2).max(80).default('PetShop 2.0'),
  country: z.string().trim().min(2).max(2).default('IN'),
  currency: z.string().trim().min(3).max(3).default('INR'),
  currencySymbol: z.string().trim().min(1).max(4).default('₹'),
  locale: z.string().trim().min(2).max(16).default('en-IN'),
  timezone: z.string().trim().min(2).max(64).default('Asia/Kolkata'),
  platformState: z.string().trim().min(2).max(80).default('Tamil Nadu'),
  legalBusinessName: z.string().trim().min(2).max(120).default('PetShop 2.0 Commerce'),
  gstin: z.string().trim().max(20).optional().nullable().default(null),
  invoicePrefix: z.string().trim().min(2).max(16).default('PS-INV'),
  taxRatePercent: z.coerce.number().min(0).max(30).default(8),
  freeShippingThreshold: z.coerce.number().min(0).max(100000).default(499),
  standardShippingFee: z.coerce.number().min(0).max(5000).default(49),
  expressShippingFee: z.coerce.number().min(0).max(5000).default(149),
  defaultCommissionPercent: z.coerce.number().min(0).max(50).default(10),
  defaultLowStockThreshold: z.coerce.number().int().min(1).max(100).default(5),
});

export type PlatformSettingsDTO = z.infer<typeof platformSettingsSchema>;

export class AdminSettingsService {
  async listAuditLogs(
    actor: AuthUser,
    args: { action?: string; entityType?: string; page?: number; pageSize?: number },
  ) {
    requirePermission(actor, PermissionKey.AUDIT_LOG_READ);
    const page = Math.max(1, args.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, args.pageSize ?? 25));

    const where: Prisma.AuditLogWhereInput = {
      ...(args.action ? { action: { contains: args.action, mode: 'insensitive' } } : {}),
      ...(args.entityType ? { entityType: args.entityType } : {}),
    };

    const [items, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        include: { actor: { select: { email: true, firstName: true, lastName: true } } },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.auditLog.count({ where }),
    ]);

    return {
      items: items.map((l) => ({
        id: l.id,
        action: l.action,
        entityType: l.entityType,
        entityId: l.entityId,
        actorEmail: l.actor?.email ?? 'SYSTEM',
        metadataJson: l.metadata ? JSON.stringify(l.metadata) : null,
        createdAt: l.createdAt.toISOString(),
      })),
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  async getPlatformSettings(actor: AuthUser): Promise<PlatformSettingsDTO> {
    requirePermission(actor, PermissionKey.ANALYTICS_READ);
    const row = await prisma.platformSetting.findUnique({ where: { key: 'PLATFORM_CONFIG' } });
    return platformSettingsSchema.parse(row?.value ?? {});
  }

  async updatePlatformSettings(actor: AuthUser, input: unknown): Promise<PlatformSettingsDTO> {
    requirePermission(actor, PermissionKey.ROLE_MANAGE);
    const parsed = platformSettingsSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('Invalid platform settings', 'BAD_USER_INPUT', {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    await prisma.$transaction(async (tx) => {
      await tx.platformSetting.upsert({
        where: { key: 'PLATFORM_CONFIG' },
        update: {
          value: parsed.data as Prisma.InputJsonValue,
          updatedById: actor.id,
        },
        create: {
          key: 'PLATFORM_CONFIG',
          value: parsed.data as Prisma.InputJsonValue,
          updatedById: actor.id,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: 'PLATFORM_SETTINGS_UPDATED',
          entityType: 'PlatformSetting',
          entityId: 'PLATFORM_CONFIG',
          metadata: parsed.data as Prisma.InputJsonValue,
        },
      });
    });

    return parsed.data;
  }

  async listReviews(actor: AuthUser, status?: ReviewStatus) {
    requirePermission(actor, PermissionKey.REVIEW_MANAGE);
    return prisma.review.findMany({
      where: status ? { status } : {},
      include: {
        product: { select: { name: true } },
        user: { select: { email: true, firstName: true, lastName: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async moderateReview(actor: AuthUser, reviewId: string, status: ReviewStatus) {
    requirePermission(actor, PermissionKey.REVIEW_MANAGE);
    return prisma.$transaction(async (tx) => {
      const updated = await tx.review.update({
        where: { id: reviewId },
        data: { status },
      });
      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: 'REVIEW_MODERATED',
          entityType: 'Review',
          entityId: reviewId,
          metadata: { status },
        },
      });
      return updated;
    });
  }

  async moderateProductApproval(
    actor: AuthUser,
    productId: string,
    approvalStatus: 'APPROVED' | 'REJECTED' | 'FLAGGED',
    isActive: boolean,
  ) {
    requirePermission(actor, PermissionKey.PRODUCT_MANAGE);
    return prisma.$transaction(async (tx) => {
      const updated = await tx.product.update({
        where: { id: productId },
        data: { approvalStatus, isActive },
      });
      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: 'PRODUCT_MODERATED',
          entityType: 'Product',
          entityId: productId,
          metadata: { approvalStatus, isActive },
        },
      });
      return updated;
    });
  }
}

export const adminSettingsService = new AdminSettingsService();
