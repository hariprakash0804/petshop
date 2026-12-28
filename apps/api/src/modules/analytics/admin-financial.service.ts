import { OrderStatus, PaymentStatus, PayoutStatus } from '@prisma/client';
import { PermissionKey } from '@petshop/shared';
import { prisma } from '../../database/prisma';
import { AppError } from '../../common/errors';
import { AuthUser, requirePermission } from '../../common/rbac';

export class AdminFinancialService {
  async getFinancialSummary(actor: AuthUser) {
    requirePermission(actor, PermissionKey.ANALYTICS_READ);

    const [
      orderAgg,
      refundAgg,
      commAgg,
      eligibleCommAgg,
      paidPayoutAgg,
      pendingPayoutAgg,
    ] = await Promise.all([
      prisma.order.aggregate({
        where: { status: { not: OrderStatus.CANCELLED } },
        _sum: {
          subtotal: true,
          discountTotal: true,
          shippingTotal: true,
          taxTotal: true,
          grandTotal: true,
        },
      }),
      prisma.payment.aggregate({
        where: { status: { in: [PaymentStatus.REFUNDED, PaymentStatus.PARTIALLY_REFUNDED] } },
        _sum: { amount: true },
      }),
      prisma.sellerCommission.aggregate({
        _sum: { commissionAmount: true, netEarnings: true },
      }),
      prisma.sellerCommission.aggregate({
        where: { isEligible: true, payoutId: null },
        _sum: { netEarnings: true },
      }),
      prisma.payout.aggregate({
        where: { status: PayoutStatus.PAID },
        _sum: { amount: true },
      }),
      prisma.payout.aggregate({
        where: { status: { in: [PayoutStatus.PENDING, PayoutStatus.PROCESSING] } },
        _sum: { amount: true },
      }),
    ]);

    return {
      grossProductSales: Number(orderAgg._sum.subtotal ?? 0),
      discounts: Number(orderAgg._sum.discountTotal ?? 0),
      shippingRevenue: Number(orderAgg._sum.shippingTotal ?? 0),
      taxCollected: Number(orderAgg._sum.taxTotal ?? 0),
      refunds: Number(refundAgg._sum.amount ?? 0),
      platformCommissions: Number(commAgg._sum.commissionAmount ?? 0),
      sellerPayableBalance: Number(eligibleCommAgg._sum.netEarnings ?? 0),
      paidSellerPayouts: Number(paidPayoutAgg._sum.amount ?? 0),
      pendingPayouts: Number(pendingPayoutAgg._sum.amount ?? 0),
    };
  }

  async listPayments(actor: AuthUser) {
    requirePermission(actor, PermissionKey.ORDER_MANAGE);
    return prisma.payment.findMany({
      include: {
        order: { select: { orderNumber: true, user: { select: { email: true } } } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async listCommissions(actor: AuthUser) {
    requirePermission(actor, PermissionKey.PAYOUT_MANAGE);
    return prisma.sellerCommission.findMany({
      include: {
        seller: { select: { businessName: true } },
        sellerOrder: { select: { orderId: true, status: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async listPayouts(actor: AuthUser) {
    requirePermission(actor, PermissionKey.PAYOUT_MANAGE);
    return prisma.payout.findMany({
      include: { seller: { select: { businessName: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async updateSellerCommissionRate(actor: AuthUser, sellerId: string, ratePercent: number) {
    requirePermission(actor, PermissionKey.PAYOUT_MANAGE);
    if (ratePercent < 0 || ratePercent > 50) {
      throw new AppError('Commission rate must be between 0% and 50%', 'BAD_USER_INPUT');
    }

    return prisma.$transaction(async (tx) => {
      const updated = await tx.sellerProfile.update({
        where: { id: sellerId },
        data: { commissionRatePercent: ratePercent },
      });

      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: 'COMMISSION_RATE_UPDATED',
          entityType: 'SellerProfile',
          entityId: sellerId,
          metadata: { ratePercent },
        },
      });

      return updated;
    });
  }
}

export const adminFinancialService = new AdminFinancialService();
