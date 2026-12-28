import { InventoryTransactionType, Prisma } from '@prisma/client';
import { PermissionKey } from '@petshop/shared';
import { prisma } from '../../database/prisma';
import { AppError } from '../../common/errors';
import { AuthUser, requirePermission } from '../../common/rbac';

export interface StockDeductionItem {
  variantId: string;
  productName: string;
  variantName: string;
  quantity: number;
}

export class InventoryService {
  /**
   * Atomically deducts stock for all items in a deterministic order to prevent deadlocks
   * and overselling under concurrent checkouts.
   */
  async deductStockAtomicTx(
    tx: Prisma.TransactionClient,
    items: StockDeductionItem[],
    orderId: string,
    actorId: string,
  ): Promise<void> {
    const sorted = [...items].sort((a, b) => a.variantId.localeCompare(b.variantId));

    for (const item of sorted) {
      const affected = await tx.$executeRaw`
        UPDATE "Inventory"
        SET "quantity" = "quantity" - ${item.quantity}, "updatedAt" = NOW()
        WHERE "variantId" = ${item.variantId}::uuid
          AND "quantity" >= ${item.quantity}
      `;

      if (affected === 0) {
        throw new AppError(
          `Insufficient inventory for ${item.productName} (${item.variantName})`,
          'BAD_USER_INPUT',
        );
      }

      const inv = await tx.inventory.findUnique({
        where: { variantId: item.variantId },
        select: { id: true },
      });

      if (inv) {
        await tx.inventoryTransaction.create({
          data: {
            inventoryId: inv.id,
            type: InventoryTransactionType.SALE,
            quantityDelta: -item.quantity,
            referenceId: orderId,
            note: `Order ${orderId} stock deduction`,
            createdById: actorId,
          },
        });
      }
    }
  }

  /**
   * Restores stock on eligible order cancellation or approved physical return.
   * Idempotent per (referenceId, type = RETURN) to prevent duplicate restoration.
   */
  async restoreStockTx(
    tx: Prisma.TransactionClient,
    items: Array<{ variantId: string; quantity: number }>,
    referenceId: string,
    actorId: string,
    note: string,
  ): Promise<void> {
    const alreadyRestored = await tx.inventoryTransaction.count({
      where: {
        referenceId,
        type: InventoryTransactionType.RETURN,
      },
    });

    if (alreadyRestored > 0) {
      return;
    }

    const sorted = [...items].sort((a, b) => a.variantId.localeCompare(b.variantId));

    for (const item of sorted) {
      const inv = await tx.inventory.update({
        where: { variantId: item.variantId },
        data: { quantity: { increment: item.quantity } },
      });

      await tx.inventoryTransaction.create({
        data: {
          inventoryId: inv.id,
          type: InventoryTransactionType.RETURN,
          quantityDelta: item.quantity,
          referenceId,
          note,
          createdById: actorId,
        },
      });
    }
  }

  async listInventoryTransactions(actor: AuthUser, limit = 50) {
    requirePermission(actor, PermissionKey.INVENTORY_MANAGE);
    return prisma.inventoryTransaction.findMany({
      include: {
        inventory: {
          include: {
            variant: {
              include: { product: true },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: Math.min(200, Math.max(1, limit)),
    });
  }
}

export const inventoryService = new InventoryService();
