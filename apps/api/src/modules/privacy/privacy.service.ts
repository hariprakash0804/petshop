import { Prisma } from '@prisma/client';
import { PermissionKey } from '@petshop/shared';
import { prisma } from '../../database/prisma';
import { AppError } from '../../common/errors';
import { AuthUser, requirePermission } from '../../common/rbac';

export class PrivacyService {
  async recordConsent(params: {
    userId: string;
    purpose: string;
    granted: boolean;
    policyVersion: string;
    source: string;
  }) {
    return prisma.privacyConsentRecord.create({
      data: params,
    });
  }

  async getMyPrivacySummary(userId: string) {
    const [consents, exports, deletions, preferences] = await Promise.all([
      prisma.privacyConsentRecord.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 25,
      }),
      prisma.dataExportRequest.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
      prisma.accountDeletionRequest.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
      prisma.notificationPreference.findUnique({ where: { userId } }),
    ]);

    return { consents, exports, deletions, preferences };
  }

  async requestDataExport(userId: string) {
    const [user, addresses, orders, consents] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          phone: true,
          createdAt: true,
        },
      }),
      prisma.address.findMany({ where: { userId } }),
      prisma.order.findMany({
        where: { userId },
        select: {
          orderNumber: true,
          status: true,
          grandTotal: true,
          currency: true,
          createdAt: true,
        },
      }),
      prisma.privacyConsentRecord.findMany({ where: { userId } }),
    ]);

    if (!user) {
      throw new AppError('User not found', 'NOT_FOUND');
    }

    const payloadJson = {
      exportedAt: new Date().toISOString(),
      user,
      addresses,
      orders: orders.map((o) => ({ ...o, grandTotal: Number(o.grandTotal) })),
      consents,
    };

    return prisma.$transaction(async (tx) => {
      const reqRecord = await tx.dataExportRequest.create({
        data: {
          userId,
          status: 'COMPLETED',
          payloadJson: payloadJson as unknown as Prisma.InputJsonValue,
          completedAt: new Date(),
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: userId,
          action: 'PRIVACY_DATA_EXPORTED',
          entityType: 'DataExportRequest',
          entityId: reqRecord.id,
        },
      });
      return reqRecord;
    });
  }

  async requestAccountDeletion(userId: string, reason?: string) {
    const existingPending = await prisma.accountDeletionRequest.findFirst({
      where: { userId, status: 'PENDING_REVIEW' },
    });
    if (existingPending) {
      return existingPending;
    }

    return prisma.$transaction(async (tx) => {
      const reqRecord = await tx.accountDeletionRequest.create({
        data: {
          userId,
          reason: reason ?? null,
          status: 'PENDING_REVIEW',
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: userId,
          action: 'ACCOUNT_DELETION_REQUESTED',
          entityType: 'AccountDeletionRequest',
          entityId: reqRecord.id,
        },
      });
      return reqRecord;
    });
  }

  async adminListDeletionRequests(actor: AuthUser) {
    requirePermission(actor, PermissionKey.USER_MANAGE);
    return prisma.accountDeletionRequest.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async adminReviewDeletionRequest(
    actor: AuthUser,
    requestId: string,
    status: 'APPROVED' | 'REJECTED',
    reviewNote?: string,
  ) {
    requirePermission(actor, PermissionKey.USER_MANAGE);
    return prisma.$transaction(async (tx) => {
      const updated = await tx.accountDeletionRequest.update({
        where: { id: requestId },
        data: {
          status,
          reviewedBy: actor.id,
          reviewNote: reviewNote ?? null,
          reviewedAt: new Date(),
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: 'ACCOUNT_DELETION_REVIEWED',
          entityType: 'AccountDeletionRequest',
          entityId: requestId,
          metadata: { status, reviewNote },
        },
      });
      return updated;
    });
  }

  async listCompliancePolicies() {
    return prisma.compliancePolicyVersion.findMany({
      orderBy: [{ policyKey: 'asc' }, { publishedAt: 'desc' }],
    });
  }

  async adminPublishCompliancePolicy(
    actor: AuthUser,
    input: { policyKey: string; version: string; title: string; summary: string },
  ) {
    requirePermission(actor, PermissionKey.ROLE_MANAGE);
    return prisma.$transaction(async (tx) => {
      const policy = await tx.compliancePolicyVersion.create({
        data: {
          policyKey: input.policyKey.trim().toUpperCase(),
          version: input.version.trim(),
          title: input.title.trim(),
          summary: input.summary.trim(),
          isActive: true,
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: 'COMPLIANCE_POLICY_PUBLISHED',
          entityType: 'CompliancePolicyVersion',
          entityId: policy.id,
          metadata: { policyKey: policy.policyKey, version: policy.version },
        },
      });
      return policy;
    });
  }
}

export const privacyService = new PrivacyService();
