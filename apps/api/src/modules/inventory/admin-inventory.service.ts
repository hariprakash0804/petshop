import { InventoryTransactionType } from '@prisma/client';
import { PermissionKey } from '@petshop/shared';
import { prisma } from '../../database/prisma';
import { AppError } from '../../common/errors';
import { AuthUser, requirePermission } from '../../common/rbac';

export class AdminInventoryService {
  async listInventory(
    actor: AuthUser,
    args: { search?: string; lowStockOnly?: boolean; outOfStockOnly?: boolean },
  ) {
    requirePermission(actor, PermissionKey.INVENTORY_MANAGE);

    const rows = await prisma.inventory.findMany({
      where: {
        ...(args.outOfStockOnly ? { quantity: 0 } : {}),
        ...(args.search && args.search.trim()
          ? {
              variant: {
                OR: [
                  { sku: { contains: args.search.trim(), mode: 'insensitive' } },
                  { product: { name: { contains: args.search.trim(), mode: 'insensitive' } } },
                ],
              },
            }
          : {}),
      },
      include: {
        variant: {
          include: {
            product: {
              include: { category: true, seller: true },
            },
          },
        },
      },
      orderBy: { quantity: 'asc' },
      take: 100,
    });

    const filtered = args.lowStockOnly
      ? rows.filter((r) => r.quantity <= r.lowStockThreshold)
      : rows;

    return filtered.map((r) => ({
      id: r.id,
      variantId: r.variantId,
      sku: r.variant.sku,
      productName: r.variant.product.name,
      variantName: r.variant.name,
      categoryName: r.variant.product.category.name,
      sellerName: r.variant.product.seller?.businessName ?? 'PetShop Platform',
      quantity: r.quantity,
      lowStockThreshold: r.lowStockThreshold,
      isLowStock: r.quantity <= r.lowStockThreshold,
    }));
  }

  async adjustInventory(
    actor: AuthUser,
    variantId: string,
    quantityDelta: number,
    note: string,
  ) {
    requirePermission(actor, PermissionKey.INVENTORY_MANAGE);

    if (quantityDelta === 0) {
      throw new AppError('Quantity adjustment cannot be zero', 'BAD_USER_INPUT');
    }

    return prisma.$transaction(async (tx) => {
      const inv = await tx.inventory.findUnique({ where: { variantId } });
      if (!inv) {
        throw new AppError('Inventory record not found', 'NOT_FOUND');
      }

      const nextQty = inv.quantity + quantityDelta;
      if (nextQty < 0) {
        throw new AppError('Inventory cannot become negative', 'BAD_USER_INPUT');
      }

      const updated = await tx.inventory.update({
        where: { id: inv.id },
        data: { quantity: nextQty },
      });

      await tx.inventoryTransaction.create({
        data: {
          inventoryId: inv.id,
          type: InventoryTransactionType.ADJUSTMENT,
          quantityDelta,
          note,
          createdById: actor.id,
        },
      });

      if (nextQty <= inv.lowStockThreshold) {
        const openAlert = await tx.lowStockAlert.findFirst({
          where: { variantId, status: { in: ['OPEN', 'ACKNOWLEDGED'] } },
        });
        if (!openAlert) {
          await tx.lowStockAlert.create({
            data: {
              inventoryId: inv.id,
              variantId,
              threshold: inv.lowStockThreshold,
              currentQuantity: nextQty,
              status: 'OPEN',
            },
          });
        }
      } else {
        await tx.lowStockAlert.updateMany({
          where: { variantId, status: { in: ['OPEN', 'ACKNOWLEDGED'] } },
          data: { status: 'RESOLVED', resolvedAt: new Date() },
        });
      }

      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: 'INVENTORY_ADJUSTED',
          entityType: 'Inventory',
          entityId: inv.id,
          metadata: { variantId, quantityDelta, nextQty, note },
        },
      });

      return updated;
    });
  }

  async listLowStockAlerts(actor: AuthUser, status?: string) {
    requirePermission(actor, PermissionKey.INVENTORY_MANAGE);
    return prisma.lowStockAlert.findMany({
      where: status ? { status } : {},
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async acknowledgeLowStockAlert(actor: AuthUser, alertId: string) {
    requirePermission(actor, PermissionKey.INVENTORY_MANAGE);
    return prisma.lowStockAlert.update({
      where: { id: alertId },
      data: { status: 'ACKNOWLEDGED', acknowledgedById: actor.id },
    });
  }
}

export const adminInventoryService = new AdminInventoryService();
