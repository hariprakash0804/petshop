import { Prisma } from '@prisma/client';
import { cartItemInputSchema, guestCartMergeItemSchema } from '@petshop/shared';
import { z } from 'zod';
import { prisma } from '../../database/prisma';
import { AppError } from '../../common/errors';

export interface CartOwner {
  userId?: string;
  guestSessionId?: string;
}

const FREE_SHIPPING_THRESHOLD = 49;
const STANDARD_SHIPPING_FEE = 5.99;

function resolveOwnerWhere(owner: CartOwner): Prisma.CartWhereUniqueInput {
  if (owner.userId) {
    return { userId: owner.userId };
  }
  if (owner.guestSessionId) {
    return { sessionId: owner.guestSessionId };
  }
  throw new AppError('Cart owner or guest session is required', 'UNAUTHENTICATED');
}

const cartItemInclude = {
  variant: {
    include: {
      inventory: true,
      product: {
        include: {
          brand: true,
          category: true,
          images: {
            orderBy: [{ isPrimary: 'desc' as const }, { sortOrder: 'asc' as const }],
            take: 1,
          },
        },
      },
    },
  },
};

function formatCartResponse(
  cart: {
    id: string;
    items: Array<
      Prisma.CartItemGetPayload<{
        include: typeof cartItemInclude;
      }>
    >;
  } | null,
  warnings: string[] = [],
) {
  if (!cart) {
    return {
      id: null,
      items: [],
      itemCount: 0,
      subtotal: 0,
      discountTotal: 0,
      shippingTotal: 0,
      grandTotal: 0,
      warnings,
    };
  }

  let subtotal = 0;
  let discountTotal = 0;
  let itemCount = 0;

  const items = cart.items.map((item) => {
    const originalUnitPrice = Number(item.variant.price);
    const effectiveUnitPrice =
      item.variant.discountPrice !== null && item.variant.discountPrice !== undefined
        ? Number(item.variant.discountPrice)
        : originalUnitPrice;
    const lineTotal = Number((effectiveUnitPrice * item.quantity).toFixed(2));
    const lineDiscount = Number(
      ((originalUnitPrice - effectiveUnitPrice) * item.quantity).toFixed(2),
    );

    subtotal += Number((originalUnitPrice * item.quantity).toFixed(2));
    discountTotal += lineDiscount;
    itemCount += item.quantity;

    return {
      id: item.id,
      variantId: item.variantId,
      quantity: item.quantity,
      unitPrice: effectiveUnitPrice,
      originalUnitPrice,
      lineTotal,
      availableStock: item.variant.inventory?.quantity ?? 0,
      variantName: item.variant.name,
      variantSku: item.variant.sku,
      product: {
        id: item.variant.product.id,
        name: item.variant.product.name,
        slug: item.variant.product.slug,
        brandName: item.variant.product.brand.name,
        categoryName: item.variant.product.category.name,
        imageUrl: item.variant.product.images[0]?.url ?? null,
      },
    };
  });

  subtotal = Number(subtotal.toFixed(2));
  discountTotal = Number(discountTotal.toFixed(2));
  const netSubtotal = Number((subtotal - discountTotal).toFixed(2));
  const shippingTotal =
    items.length === 0 ? 0 : netSubtotal >= FREE_SHIPPING_THRESHOLD ? 0 : STANDARD_SHIPPING_FEE;
  const grandTotal = Number((netSubtotal + shippingTotal).toFixed(2));

  return {
    id: cart.id,
    items,
    itemCount,
    subtotal,
    discountTotal,
    shippingTotal,
    grandTotal,
    warnings,
  };
}

export class CartService {
  async getCart(owner: CartOwner) {
    const where = resolveOwnerWhere(owner);
    const cart = await prisma.cart.findUnique({
      where,
      include: {
        items: {
          include: cartItemInclude,
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    return formatCartResponse(cart);
  }

  async addToCart(owner: CartOwner, input: unknown) {
    const parsed = cartItemInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('Invalid cart item input', 'BAD_USER_INPUT', {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const { variantId, quantity } = parsed.data;
    const where = resolveOwnerWhere(owner);

    await prisma.$transaction(async (tx) => {
      const variant = await tx.productVariant.findUnique({
        where: { id: variantId },
        include: { inventory: true, product: { include: { seller: true } } },
      });

      if (
        !variant ||
        !variant.isActive ||
        !variant.product.isActive ||
        variant.product.deletedAt !== null ||
        (variant.product.seller &&
          (variant.product.seller.status !== 'APPROVED' || !variant.product.seller.canSellProducts))
      ) {
        throw new AppError('Product variant is unavailable', 'NOT_FOUND');
      }

      const availableStock = variant.inventory?.quantity ?? 0;
      if (availableStock <= 0) {
        throw new AppError('This item is currently out of stock', 'BAD_USER_INPUT');
      }

      const cart = await tx.cart.upsert({
        where,
        update: {},
        create: owner.userId ? { userId: owner.userId } : { sessionId: owner.guestSessionId! },
      });

      const existingItem = await tx.cartItem.findUnique({
        where: { cartId_variantId: { cartId: cart.id, variantId } },
      });

      const nextQty = (existingItem?.quantity ?? 0) + quantity;
      if (nextQty > availableStock) {
        throw new AppError(
          `Only ${availableStock} unit(s) available in stock`,
          'BAD_USER_INPUT',
        );
      }

      await tx.cartItem.upsert({
        where: { cartId_variantId: { cartId: cart.id, variantId } },
        update: { quantity: nextQty },
        create: { cartId: cart.id, variantId, quantity },
      });
    });

    return this.getCart(owner);
  }

  async updateCartItem(owner: CartOwner, itemId: string, quantity: number) {
    const where = resolveOwnerWhere(owner);

    if (quantity <= 0) {
      return this.removeCartItem(owner, itemId);
    }

    if (quantity > 50) {
      throw new AppError('Maximum quantity per item is 50', 'BAD_USER_INPUT');
    }

    await prisma.$transaction(async (tx) => {
      const cart = await tx.cart.findUnique({ where });
      if (!cart) {
        throw new AppError('Cart not found', 'NOT_FOUND');
      }

      const item = await tx.cartItem.findUnique({
        where: { id: itemId },
        include: { variant: { include: { inventory: true, product: true } } },
      });

      if (!item || item.cartId !== cart.id) {
        throw new AppError('Cart item not found', 'NOT_FOUND');
      }

      const stock = item.variant.inventory?.quantity ?? 0;
      if (quantity > stock) {
        throw new AppError(`Only ${stock} unit(s) available in stock`, 'BAD_USER_INPUT');
      }

      await tx.cartItem.update({
        where: { id: itemId },
        data: { quantity },
      });
    });

    return this.getCart(owner);
  }

  async removeCartItem(owner: CartOwner, itemId: string) {
    const where = resolveOwnerWhere(owner);
    const cart = await prisma.cart.findUnique({ where });
    if (!cart) {
      throw new AppError('Cart not found', 'NOT_FOUND');
    }

    const deleted = await prisma.cartItem.deleteMany({
      where: { id: itemId, cartId: cart.id },
    });
    if (deleted.count === 0) {
      throw new AppError('Cart item not found', 'NOT_FOUND');
    }

    return this.getCart(owner);
  }

  async clearCart(owner: CartOwner) {
    const where = resolveOwnerWhere(owner);
    const cart = await prisma.cart.findUnique({ where });
    if (cart) {
      await prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
    }
    return this.getCart(owner);
  }

  async mergeGuestCart(
    userId: string,
    clientItems: unknown = [],
    guestSessionId?: string,
  ) {
    const parsedItems = z.array(guestCartMergeItemSchema).safeParse(clientItems);
    if (!parsedItems.success) {
      throw new AppError('Invalid guest cart items', 'BAD_USER_INPUT');
    }

    const warnings: string[] = [];

    await prisma.$transaction(async (tx) => {
      const userCart = await tx.cart.upsert({
        where: { userId },
        update: {},
        create: { userId },
      });

      const mergedMap = new Map<string, number>();

      if (guestSessionId) {
        const dbGuestCart = await tx.cart.findUnique({
          where: { sessionId: guestSessionId },
          include: { items: true },
        });
        if (dbGuestCart) {
          for (const item of dbGuestCart.items) {
            mergedMap.set(item.variantId, (mergedMap.get(item.variantId) ?? 0) + item.quantity);
          }
          await tx.cart.delete({ where: { id: dbGuestCart.id } });
        }
      }

      for (const item of parsedItems.data) {
        mergedMap.set(item.variantId, (mergedMap.get(item.variantId) ?? 0) + item.quantity);
      }

      for (const [variantId, guestQty] of mergedMap.entries()) {
        const variant = await tx.productVariant.findUnique({
          where: { id: variantId },
          include: { inventory: true, product: true },
        });

        if (
          !variant ||
          !variant.isActive ||
          !variant.product.isActive ||
          variant.product.deletedAt !== null
        ) {
          warnings.push('An unavailable item from your guest cart was removed.');
          continue;
        }

        const stock = variant.inventory?.quantity ?? 0;
        if (stock <= 0) {
          warnings.push(`${variant.product.name} (${variant.name}) is out of stock and was skipped.`);
          continue;
        }

        const existing = await tx.cartItem.findUnique({
          where: { cartId_variantId: { cartId: userCart.id, variantId } },
        });

        const desiredQty = (existing?.quantity ?? 0) + guestQty;
        const finalQty = Math.min(desiredQty, stock, 50);

        if (finalQty < desiredQty) {
          warnings.push(
            `${variant.product.name} (${variant.name}) quantity adjusted to available stock (${finalQty}).`,
          );
        }

        await tx.cartItem.upsert({
          where: { cartId_variantId: { cartId: userCart.id, variantId } },
          update: { quantity: finalQty },
          create: { cartId: userCart.id, variantId, quantity: finalQty },
        });
      }
    });

    const cart = await prisma.cart.findUnique({
      where: { userId },
      include: {
        items: {
          include: cartItemInclude,
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    return formatCartResponse(cart, warnings);
  }
}

export const cartService = new CartService();
