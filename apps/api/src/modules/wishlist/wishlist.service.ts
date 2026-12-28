import { prisma } from '../../database/prisma';
import { AppError } from '../../common/errors';
import { cartService } from '../cart/cart.service';

export class WishlistService {
  async getWishlist(userId: string) {
    const wishlist = await prisma.wishlist.findUnique({
      where: { userId },
      include: {
        items: {
          include: { product: true },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    return wishlist?.items.filter((i) => i.product.isActive && !i.product.deletedAt) ?? [];
  }

  async addToWishlist(userId: string, productId: string) {
    const product = await prisma.product.findFirst({
      where: { id: productId, isActive: true, deletedAt: null },
    });
    if (!product) {
      throw new AppError('Product not found', 'NOT_FOUND');
    }

    await prisma.$transaction(async (tx) => {
      const wishlist = await tx.wishlist.upsert({
        where: { userId },
        update: {},
        create: { userId },
      });

      await tx.wishlistItem.upsert({
        where: { wishlistId_productId: { wishlistId: wishlist.id, productId } },
        update: {},
        create: { wishlistId: wishlist.id, productId },
      });
    });

    return this.getWishlist(userId);
  }

  async removeFromWishlist(userId: string, productId: string) {
    const wishlist = await prisma.wishlist.findUnique({ where: { userId } });
    if (wishlist) {
      await prisma.wishlistItem.deleteMany({
        where: { wishlistId: wishlist.id, productId },
      });
    }
    return this.getWishlist(userId);
  }

  async clearWishlist(userId: string) {
    const wishlist = await prisma.wishlist.findUnique({ where: { userId } });
    if (wishlist) {
      await prisma.wishlistItem.deleteMany({ where: { wishlistId: wishlist.id } });
    }
    return [];
  }

  async moveToCart(userId: string, productId: string, variantId?: string) {
    let targetVariantId = variantId;

    if (!targetVariantId) {
      const firstVariant = await prisma.productVariant.findFirst({
        where: {
          productId,
          isActive: true,
          inventory: { quantity: { gt: 0 } },
        },
        orderBy: { price: 'asc' },
      });
      if (!firstVariant) {
        throw new AppError('No in-stock variant available for this product', 'BAD_USER_INPUT');
      }
      targetVariantId = firstVariant.id;
    }

    await cartService.addToCart({ userId }, { variantId: targetVariantId, quantity: 1 });
    return this.removeFromWishlist(userId, productId);
  }

  async mergeGuestWishlist(userId: string, productIds: string[]) {
    if (productIds.length === 0) {
      return this.getWishlist(userId);
    }

    const validProducts = await prisma.product.findMany({
      where: { id: { in: productIds }, isActive: true, deletedAt: null },
      select: { id: true },
    });

    if (validProducts.length > 0) {
      await prisma.$transaction(async (tx) => {
        const wishlist = await tx.wishlist.upsert({
          where: { userId },
          update: {},
          create: { userId },
        });
        for (const p of validProducts) {
          await tx.wishlistItem.upsert({
            where: { wishlistId_productId: { wishlistId: wishlist.id, productId: p.id } },
            update: {},
            create: { wishlistId: wishlist.id, productId: p.id },
          });
        }
      });
    }

    return this.getWishlist(userId);
  }
}

export const wishlistService = new WishlistService();
