import { OrderStatus, PaymentProvider, PaymentStatus, Prisma, ReturnStatus } from '@prisma/client';
import {
  PermissionKey,
  ShippingMethod,
  cancelOrderSchema,
  placeOrderSchema,
  requestReturnSchema,
} from '@petshop/shared';
import { prisma } from '../../database/prisma';
import { AppError } from '../../common/errors';
import { AuthUser, requirePermission } from '../../common/rbac';
import { couponService } from '../coupons/coupon.service';
import { inventoryService } from '../inventory/inventory.service';
import { commissionService } from '../marketplace/commission.service';
import { paymentService } from '../payments/payment.service';
import { PricableItemInput, pricingService } from '../pricing/pricing.service';
import { shippingService } from '../shipping/shipping.service';

const ADMIN_ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['PROCESSING', 'CANCELLED'],
  PROCESSING: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED'],
  DELIVERED: ['RETURN_REQUESTED'],
  CANCELLED: [],
  RETURN_REQUESTED: ['RETURNED', 'DELIVERED'],
  RETURNED: [],
};

const CUSTOMER_CANCELLABLE_STATUSES: OrderStatus[] = ['PENDING', 'CONFIRMED'];

function generateOrderNumber(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randPart = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `PS-${datePart}-${randPart}`;
}

const orderInclude = {
  items: true,
  statusHistory: { orderBy: { createdAt: 'asc' as const } },
  payments: { include: { transactions: { orderBy: { createdAt: 'asc' as const } } } },
  returnRequests: { orderBy: { createdAt: 'desc' as const } },
  user: { select: { id: true, email: true, firstName: true, lastName: true } },
};

export class OrderService {
  private async loadAndValidateCartItems(userId: string): Promise<{
    cartId: string;
    pricableItems: PricableItemInput[];
    productIncrements: Map<string, number>;
  }> {
    const cart = await prisma.cart.findUnique({
      where: { userId },
      include: {
        items: {
          include: {
            variant: {
              include: {
                inventory: true,
                product: { include: { seller: true } },
              },
            },
          },
        },
      },
    });

    if (!cart || cart.items.length === 0) {
      throw new AppError('Your cart is empty', 'BAD_USER_INPUT');
    }

    const pricableItems: PricableItemInput[] = [];
    const productIncrements = new Map<string, number>();

    for (const item of cart.items) {
      const { variant } = item;
      if (
        !variant.isActive ||
        !variant.product.isActive ||
        variant.product.deletedAt !== null ||
        (variant.product.seller &&
          (variant.product.seller.status !== 'APPROVED' || !variant.product.seller.canSellProducts))
      ) {
        throw new AppError(
          `Product "${variant.product.name}" is no longer available`,
          'BAD_USER_INPUT',
        );
      }

      const stock = variant.inventory?.quantity ?? 0;
      if (stock < item.quantity) {
        throw new AppError(
          `Insufficient stock for "${variant.product.name}" (${variant.name}). Available: ${stock}`,
          'BAD_USER_INPUT',
        );
      }

      const originalUnitPrice = Number(variant.price);
      const effectiveUnitPrice =
        variant.discountPrice !== null && variant.discountPrice !== undefined
          ? Number(variant.discountPrice)
          : originalUnitPrice;

      pricableItems.push({
        variantId: variant.id,
        productName: variant.product.name,
        variantName: variant.name,
        sku: variant.sku,
        originalUnitPrice,
        effectiveUnitPrice,
        quantity: item.quantity,
      });

      productIncrements.set(
        variant.productId,
        (productIncrements.get(variant.productId) ?? 0) + item.quantity,
      );
    }

    return { cartId: cart.id, pricableItems, productIncrements };
  }

  async previewCheckout(
    userId: string,
    params: { shippingMethod?: ShippingMethod; couponCode?: string | null },
  ) {
    const { pricableItems } = await this.loadAndValidateCartItems(userId);
    return pricingService.calculateCheckoutPricing({
      userId,
      items: pricableItems,
      shippingMethod: params.shippingMethod ?? 'STANDARD',
      couponCode: params.couponCode,
    });
  }

  async placeOrder(userId: string, input: unknown) {
    const parsed = placeOrderSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('Invalid checkout input', 'BAD_USER_INPUT', {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const data = parsed.data;

    // 1. Idempotency check to prevent duplicate submissions
    const existingOrder = await prisma.order.findUnique({
      where: { idempotencyKey: data.idempotencyKey },
      include: orderInclude,
    });
    if (existingOrder) {
      if (existingOrder.userId !== userId) {
        throw new AppError('Invalid idempotency key', 'CONFLICT');
      }
      return existingOrder;
    }

    // 2. Validate delivery address ownership & completeness
    const address = await prisma.address.findUnique({ where: { id: data.addressId } });
    if (!address || address.userId !== userId) {
      throw new AppError('Delivery address not found', 'NOT_FOUND');
    }
    shippingService.validateAddress(address);

    // 3. Validate cart items & compute backend-authoritative pricing
    const { cartId, pricableItems, productIncrements } = await this.loadAndValidateCartItems(userId);
    const pricing = await pricingService.calculateCheckoutPricing({
      userId,
      items: pricableItems,
      shippingMethod: data.shippingMethod,
      couponCode: data.couponCode,
    });

    const addressSnapshot = {
      recipient: address.recipient,
      phone: address.phone,
      streetLine1: address.streetLine1,
      streetLine2: address.streetLine2,
      city: address.city,
      state: address.state,
      postalCode: address.postalCode,
      country: address.country,
      addressType: address.addressType,
    };

    // 4. Transactional Order Creation + Atomic Stock Deduction + Coupon Redemption + Payment + Cart Clear
    const createdOrderId = await prisma.$transaction(async (tx) => {
      const order = await tx.order.create({
        data: {
          orderNumber: generateOrderNumber(),
          userId,
          status: OrderStatus.PENDING,
          subtotal: pricing.subtotal,
          discountTotal: pricing.discountTotal,
          shippingTotal: pricing.shippingTotal,
          taxTotal: pricing.taxTotal,
          grandTotal: pricing.grandTotal,
          shippingMethod: data.shippingMethod,
          paymentMethod: data.paymentMethod as PaymentProvider,
          shippingAddressSnapshot: addressSnapshot as Prisma.InputJsonValue,
          couponId: pricing.appliedCouponId,
          idempotencyKey: data.idempotencyKey,
          notes: data.notes ?? null,
          items: {
            create: pricableItems.map((item) => ({
              variantId: item.variantId,
              productNameSnapshot: item.productName,
              variantNameSnapshot: item.variantName,
              skuSnapshot: item.sku,
              originalUnitPrice: item.originalUnitPrice,
              unitPrice: item.effectiveUnitPrice,
              discountAmount: Number(
                ((item.originalUnitPrice - item.effectiveUnitPrice) * item.quantity).toFixed(2),
              ),
              quantity: item.quantity,
              lineTotal: Number((item.effectiveUnitPrice * item.quantity).toFixed(2)),
            })),
          },
          statusHistory: {
            create: {
              fromStatus: null,
              toStatus: OrderStatus.PENDING,
              changedById: userId,
              note: 'Order placed',
            },
          },
        },
      });

      await inventoryService.deductStockAtomicTx(
        tx,
        pricableItems.map((i) => ({
          variantId: i.variantId,
          productName: i.productName,
          variantName: i.variantName,
          quantity: i.quantity,
        })),
        order.id,
        userId,
      );

      for (const [productId, qty] of productIncrements.entries()) {
        await tx.product.update({
          where: { id: productId },
          data: { soldCount: { increment: qty } },
        });
      }

      if (pricing.appliedCouponId) {
        await couponService.redeemCouponTx(tx, pricing.appliedCouponId, userId, order.id);
      }

      await paymentService.createPaymentTx(tx, {
        orderId: order.id,
        provider: data.paymentMethod as PaymentProvider,
        amount: pricing.grandTotal,
        idempotencyKey: `pay_${data.idempotencyKey}`,
      });

      await commissionService.createSellerOrdersTx(tx, order.id);

      await tx.cartItem.deleteMany({ where: { cartId } });

      await tx.notification.create({
        data: {
          userId,
          type: 'ORDER_CONFIRMATION',
          title: `Order #${order.orderNumber} Placed`,
          message: `Thank you! Your order of $${pricing.grandTotal.toFixed(2)} has been received.`,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: userId,
          action: 'ORDER_CREATED',
          entityType: 'Order',
          entityId: order.id,
          metadata: {
            orderNumber: order.orderNumber,
            grandTotal: pricing.grandTotal,
            paymentMethod: data.paymentMethod,
          },
        },
      });

      return order.id;
    });

    return prisma.order.findUniqueOrThrow({
      where: { id: createdOrderId },
      include: orderInclude,
    });
  }

  async getMyOrders(userId: string) {
    return prisma.order.findMany({
      where: { userId },
      include: orderInclude,
      orderBy: { createdAt: 'desc' },
    });
  }

  async getMyOrder(userId: string, orderId: string) {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: orderInclude,
    });
    if (!order || order.userId !== userId) {
      throw new AppError('Order not found', 'NOT_FOUND');
    }
    return order;
  }

  async trackOrder(userId: string, orderNumber: string) {
    const order = await prisma.order.findUnique({
      where: { orderNumber },
      include: orderInclude,
    });
    if (!order || order.userId !== userId) {
      throw new AppError('Order not found', 'NOT_FOUND');
    }
    return order;
  }

  async cancelOrderByCustomer(userId: string, input: unknown) {
    const parsed = cancelOrderSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('Invalid cancellation input', 'BAD_USER_INPUT');
    }

    const { orderId, reason } = parsed.data;
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { items: true, payments: true },
    });

    if (!order || order.userId !== userId) {
      throw new AppError('Order not found', 'NOT_FOUND');
    }

    if (!CUSTOMER_CANCELLABLE_STATUSES.includes(order.status)) {
      throw new AppError(
        `Order in status ${order.status} cannot be cancelled by customer`,
        'BAD_USER_INPUT',
      );
    }

    await this.cancelOrderInternal(order, userId, reason);
    return this.getMyOrder(userId, orderId);
  }

  async adminListOrders(
    actor: AuthUser,
    filter?: { status?: OrderStatus; search?: string; dateFrom?: string; dateTo?: string },
  ) {
    requirePermission(actor, PermissionKey.ORDER_MANAGE);

    const where: Prisma.OrderWhereInput = {};
    if (filter?.status) {
      where.status = filter.status;
    }
    if (filter?.search && filter.search.trim()) {
      const q = filter.search.trim();
      where.OR = [
        { orderNumber: { contains: q, mode: 'insensitive' } },
        { user: { email: { contains: q, mode: 'insensitive' } } },
      ];
    }
    if (filter?.dateFrom || filter?.dateTo) {
      where.createdAt = {
        ...(filter.dateFrom ? { gte: new Date(filter.dateFrom) } : {}),
        ...(filter.dateTo ? { lte: new Date(filter.dateTo) } : {}),
      };
    }

    return prisma.order.findMany({
      where,
      include: orderInclude,
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async adminGetOrder(actor: AuthUser, orderId: string) {
    requirePermission(actor, PermissionKey.ORDER_MANAGE);
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: orderInclude,
    });
    if (!order) {
      throw new AppError('Order not found', 'NOT_FOUND');
    }
    return order;
  }

  async adminUpdateOrderStatus(
    actor: AuthUser,
    orderId: string,
    nextStatus: OrderStatus,
    note?: string,
  ) {
    requirePermission(actor, PermissionKey.ORDER_MANAGE);
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { items: true, payments: true },
    });
    if (!order) {
      throw new AppError('Order not found', 'NOT_FOUND');
    }

    if (order.status === nextStatus) {
      return this.adminGetOrder(actor, orderId);
    }

    const allowed = ADMIN_ORDER_TRANSITIONS[order.status] ?? [];
    if (!allowed.includes(nextStatus)) {
      throw new AppError(
        `Invalid order status transition from ${order.status} to ${nextStatus}`,
        'BAD_USER_INPUT',
      );
    }

    if (nextStatus === OrderStatus.CANCELLED) {
      await this.cancelOrderInternal(order, actor.id, note ?? 'Cancelled by admin');
      return this.adminGetOrder(actor, orderId);
    }

    await prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: orderId },
        data: { status: nextStatus },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId,
          fromStatus: order.status,
          toStatus: nextStatus,
          changedById: actor.id,
          note: note ?? null,
        },
      });

      // Sync SellerOrder status across all fulfillment transitions
      await tx.sellerOrder.updateMany({
        where: { orderId },
        data: { status: nextStatus },
      });

      // If COD order is delivered, mark COD payment as PAID automatically and unlock seller commissions
      if (nextStatus === OrderStatus.DELIVERED) {
        if (order.paymentMethod === PaymentProvider.COD) {
          for (const p of order.payments) {
            if (p.status === PaymentStatus.PENDING) {
              await paymentService.transitionPaymentStatusTx(tx, {
                paymentId: p.id,
                nextStatus: PaymentStatus.PAID,
                note: 'COD collected upon delivery',
              });
            }
          }
        }

        await tx.sellerOrder.updateMany({
          where: { orderId },
          data: { status: OrderStatus.DELIVERED },
        });

        const sellerOrders = await tx.sellerOrder.findMany({
          where: { orderId },
          select: { id: true },
        });
        if (sellerOrders.length > 0) {
          await tx.sellerCommission.updateMany({
            where: { sellerOrderId: { in: sellerOrders.map((s) => s.id) } },
            data: { isEligible: true },
          });
        }
      }

      await tx.notification.create({
        data: {
          userId: order.userId,
          type: 'ORDER_STATUS',
          title: `Order #${order.orderNumber} ${nextStatus}`,
          message: `Your order status is now ${nextStatus}.`,
        },
      });
    });

    return this.adminGetOrder(actor, orderId);
  }

  private async cancelOrderInternal(
    order: {
      id: string;
      orderNumber: string;
      userId: string;
      status: OrderStatus;
      items: Array<{ variantId: string; quantity: number }>;
      payments: Array<{ id: string; status: PaymentStatus }>;
    },
    actorId: string,
    reason: string,
  ) {
    await prisma.$transaction(async (tx) => {
      const updated = await tx.order.updateMany({
        where: { id: order.id, status: order.status },
        data: { status: OrderStatus.CANCELLED },
      });

      if (updated.count === 0) {
        throw new AppError('Order status changed concurrently or is already cancelled', 'CONFLICT');
      }

      await tx.sellerOrder.updateMany({
        where: { orderId: order.id },
        data: { status: OrderStatus.CANCELLED },
      });

      const sellerOrders = await tx.sellerOrder.findMany({
        where: { orderId: order.id },
        select: { id: true },
      });
      if (sellerOrders.length > 0) {
        await tx.sellerCommission.updateMany({
          where: { sellerOrderId: { in: sellerOrders.map((s) => s.id) }, payoutId: null },
          data: { isEligible: false },
        });
      }

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          fromStatus: order.status,
          toStatus: OrderStatus.CANCELLED,
          changedById: actorId,
          note: reason,
        },
      });

      await inventoryService.restoreStockTx(
        tx,
        order.items.map((i) => ({ variantId: i.variantId, quantity: i.quantity })),
        order.id,
        actorId,
        `Order #${order.orderNumber} cancellation stock restoration`,
      );

      for (const payment of order.payments) {
        if (payment.status === PaymentStatus.PENDING || payment.status === PaymentStatus.AUTHORIZED) {
          await paymentService.transitionPaymentStatusTx(tx, {
            paymentId: payment.id,
            nextStatus: PaymentStatus.CANCELLED,
            note: reason,
          });
        } else if (payment.status === PaymentStatus.PAID) {
          await paymentService.transitionPaymentStatusTx(tx, {
            paymentId: payment.id,
            nextStatus: PaymentStatus.REFUNDED,
            note: `Refund triggered by cancellation: ${reason}`,
          });
        }
      }

      await tx.notification.create({
        data: {
          userId: order.userId,
          type: 'ORDER_STATUS',
          title: `Order #${order.orderNumber} Cancelled`,
          message: `Your order has been cancelled. Reason: ${reason}`,
        },
      });
    });
  }

  async requestReturn(userId: string, input: unknown) {
    const parsed = requestReturnSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('Invalid return request input', 'BAD_USER_INPUT');
    }

    const { orderId, reason, description } = parsed.data;
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { returnRequests: true },
    });

    if (!order || order.userId !== userId) {
      throw new AppError('Order not found', 'NOT_FOUND');
    }

    if (order.status !== OrderStatus.DELIVERED) {
      throw new AppError('Only delivered orders are eligible for return requests', 'BAD_USER_INPUT');
    }

    const hasPending = order.returnRequests.some((r) => r.status === ReturnStatus.PENDING);
    if (hasPending) {
      throw new AppError('A return request is already pending for this order', 'CONFLICT');
    }

    return prisma.$transaction(async (tx) => {
      const reqRecord = await tx.returnRequest.create({
        data: {
          orderId,
          userId,
          reason,
          description: description ?? null,
          status: ReturnStatus.PENDING,
          refundStatus: 'NONE',
        },
      });

      await tx.order.update({
        where: { id: orderId },
        data: { status: OrderStatus.RETURN_REQUESTED },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId,
          fromStatus: OrderStatus.DELIVERED,
          toStatus: OrderStatus.RETURN_REQUESTED,
          changedById: userId,
          note: reason,
        },
      });

      return reqRecord;
    });
  }

  async approveReturn(
    actor: AuthUser,
    returnRequestId: string,
    note?: string,
    restoreInventory = true,
  ) {
    requirePermission(actor, PermissionKey.ORDER_MANAGE);

    const reqRecord = await prisma.returnRequest.findUnique({
      where: { id: returnRequestId },
      include: { order: { include: { items: true, payments: true } } },
    });

    if (!reqRecord) {
      throw new AppError('Return request not found', 'NOT_FOUND');
    }
    if (reqRecord.status !== ReturnStatus.PENDING) {
      throw new AppError('Return request has already been processed', 'CONFLICT');
    }

    return prisma.$transaction(async (tx) => {
      const shouldRestore = restoreInventory && !reqRecord.inventoryRestored;

      if (shouldRestore) {
        await inventoryService.restoreStockTx(
          tx,
          reqRecord.order.items.map((i) => ({ variantId: i.variantId, quantity: i.quantity })),
          reqRecord.order.id,
          actor.id,
          `Approved return #${reqRecord.id} stock restoration`,
        );
      }

      const refundStatus =
        reqRecord.order.paymentMethod === PaymentProvider.COD
          ? 'MANUAL_REFUND_INITIATED'
          : 'REFUNDED';

      const updated = await tx.returnRequest.update({
        where: { id: returnRequestId },
        data: {
          status: ReturnStatus.APPROVED,
          refundStatus,
          refundAmount: reqRecord.order.grandTotal,
          inventoryRestored: shouldRestore || reqRecord.inventoryRestored,
          resolutionNote: note ?? 'Return approved',
        },
      });

      await tx.order.update({
        where: { id: reqRecord.order.id },
        data: { status: OrderStatus.RETURNED },
      });

      await tx.sellerOrder.updateMany({
        where: { orderId: reqRecord.order.id },
        data: { status: OrderStatus.RETURNED },
      });

      const sellerOrders = await tx.sellerOrder.findMany({
        where: { orderId: reqRecord.order.id },
        select: { id: true },
      });
      if (sellerOrders.length > 0) {
        await tx.sellerCommission.updateMany({
          where: { sellerOrderId: { in: sellerOrders.map((s) => s.id) }, payoutId: null },
          data: { isEligible: false },
        });
      }

      await tx.orderStatusHistory.create({
        data: {
          orderId: reqRecord.order.id,
          fromStatus: reqRecord.order.status,
          toStatus: OrderStatus.RETURNED,
          changedById: actor.id,
          note: note ?? 'Return approved',
        },
      });

      for (const payment of reqRecord.order.payments) {
        if (payment.status === PaymentStatus.PAID) {
          await paymentService.transitionPaymentStatusTx(tx, {
            paymentId: payment.id,
            nextStatus: PaymentStatus.REFUNDED,
            note: note ?? 'Order return approved',
          });
        }
      }

      return updated;
    });
  }

  async rejectReturn(actor: AuthUser, returnRequestId: string, note: string) {
    requirePermission(actor, PermissionKey.ORDER_MANAGE);

    const reqRecord = await prisma.returnRequest.findUnique({
      where: { id: returnRequestId },
      include: { order: true },
    });

    if (!reqRecord) {
      throw new AppError('Return request not found', 'NOT_FOUND');
    }
    if (reqRecord.status !== ReturnStatus.PENDING) {
      throw new AppError('Return request has already been processed', 'CONFLICT');
    }

    return prisma.$transaction(async (tx) => {
      const updated = await tx.returnRequest.update({
        where: { id: returnRequestId },
        data: {
          status: ReturnStatus.REJECTED,
          refundStatus: 'REJECTED',
          resolutionNote: note,
        },
      });

      await tx.order.update({
        where: { id: reqRecord.order.id },
        data: { status: OrderStatus.DELIVERED },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: reqRecord.order.id,
          fromStatus: reqRecord.order.status,
          toStatus: OrderStatus.DELIVERED,
          changedById: actor.id,
          note: `Return rejected: ${note}`,
        },
      });

      return updated;
    });
  }
}

export const orderService = new OrderService();
