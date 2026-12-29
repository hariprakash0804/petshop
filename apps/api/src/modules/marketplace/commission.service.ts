import { PayoutStatus, Prisma } from '@prisma/client';
import { PermissionKey } from '@petshop/shared';
import { prisma } from '../../database/prisma';
import { AppError } from '../../common/errors';
import { AuthUser, requirePermission } from '../../common/rbac';

export class CommissionService {
  /**
   * Attributes order items belonging to marketplace sellers into SellerOrder + SellerCommission.
   * Commissions start with isEligible = false until fulfillment + payment conditions are satisfied.
   */
  async createSellerOrdersTx(tx: Prisma.TransactionClient, orderId: string): Promise<void> {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      include: {
        items: {
          include: {
            variant: {
              include: {
                product: {
                  include: { seller: true },
                },
              },
            },
          },
        },
      },
    });

    if (!order) return;

    const grouped = new Map<
      string,
      {
        commissionRate: number;
        items: Array<{
          orderItemId: string;
          productNameSnapshot: string;
          variantNameSnapshot: string;
          quantity: number;
          lineTotal: number;
        }>;
      }
    >();

    for (const item of order.items) {
      const seller = item.variant.product.seller;
      if (!seller) continue;

      const entry = grouped.get(seller.id) ?? {
        commissionRate: Number(seller.commissionRatePercent),
        items: [],
      };
      entry.items.push({
        orderItemId: item.id,
        productNameSnapshot: item.productNameSnapshot,
        variantNameSnapshot: item.variantNameSnapshot,
        quantity: item.quantity,
        lineTotal: Number(item.lineTotal),
      });
      grouped.set(seller.id, entry);
    }

    for (const [sellerId, group] of grouped.entries()) {
      const gross = Number(
        group.items.reduce((sum, i) => sum + i.lineTotal, 0).toFixed(2),
      );
      const commissionAmount = Number(((gross * group.commissionRate) / 100).toFixed(2));
      const netSellerEarnings = Number((gross - commissionAmount).toFixed(2));

      const sellerOrder = await tx.sellerOrder.create({
        data: {
          orderId,
          sellerId,
          status: order.status,
          grossAmount: gross,
          commissionAmount,
          netSellerEarnings,
          items: {
            create: group.items,
          },
        },
      });

      await tx.sellerCommission.create({
        data: {
          sellerId,
          sellerOrderId: sellerOrder.id,
          commissionRate: group.commissionRate,
          commissionAmount,
          netEarnings: netSellerEarnings,
          isEligible: false,
        },
      });
    }
  }

  /**
   * Releases seller payout ONLY for commissions marked isEligible = true (fulfilled & paid).
   */
  async releaseSellerPayout(actor: AuthUser, sellerId: string, reference?: string) {
    requirePermission(actor, PermissionKey.PAYOUT_MANAGE);

    return prisma.$transaction(async (tx) => {
      const eligible = await tx.sellerCommission.findMany({
        where: {
          sellerId,
          isEligible: true,
          payoutId: null,
        },
      });

      if (eligible.length === 0) {
        throw new AppError(
          'No eligible fulfilled commissions available for payout release',
          'BAD_USER_INPUT',
        );
      }

      const totalAmount = Number(
        eligible.reduce((sum, c) => sum + Number(c.netEarnings), 0).toFixed(2),
      );

      const payout = await tx.payout.create({
        data: {
          sellerId,
          amount: totalAmount,
          status: PayoutStatus.PAID,
          reference: reference ?? `PAYOUT-${Date.now()}`,
          releasedById: actor.id,
          releasedAt: new Date(),
        },
      });

      const updated = await tx.sellerCommission.updateMany({
        where: { id: { in: eligible.map((c) => c.id) }, payoutId: null },
        data: { payoutId: payout.id },
      });

      if (updated.count !== eligible.length) {
        throw new AppError(
          'Concurrent payout modification detected. Please retry.',
          'CONFLICT',
        );
      }

      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: 'SELLER_PAYOUT_RELEASED',
          entityType: 'Payout',
          entityId: payout.id,
          metadata: { sellerId, amount: totalAmount, commissionCount: eligible.length },
        },
      });

      return payout;
    });
  }
}

export const commissionService = new CommissionService();
