import { OrderStatus, PaymentProvider, PaymentStatus, Prisma } from '@prisma/client';
import { PermissionKey } from '@petshop/shared';
import { prisma } from '../../database/prisma';
import { AppError } from '../../common/errors';
import { AuthUser, requirePermission } from '../../common/rbac';
import {
  createGatewayProvider,
  GatewayProvider,
  toIntegerPaise,
} from './razorpay.provider';

export interface PaymentAdapter {
  readonly provider: PaymentProvider;
  validateEligibility(amount: number): void;
  initialStatus(): PaymentStatus;
}

class CodPaymentAdapter implements PaymentAdapter {
  readonly provider = PaymentProvider.COD;

  validateEligibility(amount: number): void {
    if (amount <= 0) {
      throw new AppError('Order amount must be greater than zero', 'BAD_USER_INPUT');
    }
    if (amount > 2500) {
      throw new AppError('Cash on Delivery is unavailable for orders above 2,500', 'BAD_USER_INPUT');
    }
  }

  initialStatus(): PaymentStatus {
    return PaymentStatus.PENDING;
  }
}

class StripeStubAdapter implements PaymentAdapter {
  readonly provider = PaymentProvider.STRIPE_STUB;

  validateEligibility(amount: number): void {
    if (amount <= 0) {
      throw new AppError('Order amount must be greater than zero', 'BAD_USER_INPUT');
    }
  }

  initialStatus(): PaymentStatus {
    return PaymentStatus.PENDING;
  }
}

class RazorpayAdapter implements PaymentAdapter {
  readonly provider = PaymentProvider.RAZORPAY;

  validateEligibility(amount: number): void {
    toIntegerPaise(amount);
  }

  initialStatus(): PaymentStatus {
    return PaymentStatus.PENDING;
  }
}

const VALID_PAYMENT_TRANSITIONS: Record<PaymentStatus, PaymentStatus[]> = {
  PENDING: ['PROCESSING', 'AUTHORIZED', 'PAID', 'FAILED', 'CANCELLED'],
  PROCESSING: ['AUTHORIZED', 'PAID', 'FAILED', 'CANCELLED'],
  AUTHORIZED: ['PAID', 'CANCELLED', 'FAILED'],
  PAID: ['REFUND_PENDING', 'REFUNDED', 'PARTIALLY_REFUNDED'],
  FAILED: ['PENDING', 'PROCESSING', 'AUTHORIZED', 'PAID', 'CANCELLED'],
  CANCELLED: [],
  REFUND_PENDING: ['PARTIALLY_REFUNDED', 'REFUNDED', 'PAID'],
  REFUNDED: [],
  PARTIALLY_REFUNDED: ['REFUND_PENDING', 'REFUNDED'],
};

export class PaymentService {
  private readonly adapters: Record<PaymentProvider, PaymentAdapter> = {
    COD: new CodPaymentAdapter(),
    STRIPE_STUB: new StripeStubAdapter(),
    RAZORPAY: new RazorpayAdapter(),
  };

  getAdapter(provider: PaymentProvider): PaymentAdapter {
    const adapter = this.adapters[provider];
    if (!adapter) {
      throw new AppError(`Unsupported payment provider: ${provider}`, 'BAD_USER_INPUT');
    }
    return adapter;
  }

  async createPaymentTx(
    tx: Prisma.TransactionClient,
    params: {
      orderId: string;
      provider: PaymentProvider;
      amount: number;
      idempotencyKey: string;
    },
  ) {
    const adapter = this.getAdapter(params.provider);
    adapter.validateEligibility(params.amount);

    const existing = await tx.payment.findUnique({
      where: { idempotencyKey: params.idempotencyKey },
    });
    if (existing) {
      return existing;
    }

    const status = adapter.initialStatus();
    const amountPaise = toIntegerPaise(params.amount);
    const payment = await tx.payment.create({
      data: {
        orderId: params.orderId,
        provider: params.provider,
        status,
        amount: params.amount,
        currency: 'INR',
        amountPaise,
        idempotencyKey: params.idempotencyKey,
        transactionRef: `${params.provider}-${params.orderId.slice(0, 8).toUpperCase()}`,
      },
    });

    await tx.paymentTransaction.create({
      data: {
        paymentId: payment.id,
        status,
        amount: params.amount,
        providerRef: payment.transactionRef,
        note: `Initial ${params.provider} payment record`,
      },
    });

    return payment;
  }

  async transitionPaymentStatusTx(
    tx: Prisma.TransactionClient,
    params: {
      paymentId: string;
      nextStatus: PaymentStatus;
      providerRef?: string;
      providerPaymentId?: string;
      note?: string;
    },
  ) {
    const payment = await tx.payment.findUnique({ where: { id: params.paymentId } });
    if (!payment) {
      throw new AppError('Payment record not found', 'NOT_FOUND');
    }

    if (payment.status === params.nextStatus) {
      return payment;
    }

    const allowed = VALID_PAYMENT_TRANSITIONS[payment.status] ?? [];
    if (!allowed.includes(params.nextStatus)) {
      throw new AppError(
        `Invalid payment status transition from ${payment.status} to ${params.nextStatus}`,
        'BAD_USER_INPUT',
      );
    }

    const updated = await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: params.nextStatus,
        ...(params.providerRef ? { transactionRef: params.providerRef } : {}),
        ...(params.providerPaymentId ? { providerPaymentId: params.providerPaymentId } : {}),
      },
    });

    await tx.paymentTransaction.create({
      data: {
        paymentId: payment.id,
        status: params.nextStatus,
        amount: payment.amount,
        providerRef: params.providerRef ?? payment.transactionRef,
        note: params.note ?? `Transitioned from ${payment.status} to ${params.nextStatus}`,
      },
    });

    return updated;
  }

  async transitionPaymentStatus(params: {
    paymentId: string;
    nextStatus: PaymentStatus;
    providerRef?: string;
    note?: string;
  }) {
    return prisma.$transaction((tx) => this.transitionPaymentStatusTx(tx, params));
  }

  async createRazorpayOrderForCustomer(
    userId: string,
    orderId: string,
    gateway: GatewayProvider = createGatewayProvider(),
  ) {
    const order = await prisma.order.findFirst({
      where: { id: orderId, userId },
      include: { payments: { orderBy: { createdAt: 'desc' }, take: 1 } },
    });
    if (!order) {
      throw new AppError('Order not found', 'NOT_FOUND');
    }

    if (order.status === OrderStatus.CANCELLED) {
      throw new AppError('Cannot pay for a cancelled order', 'BAD_USER_INPUT');
    }

    const payment = order.payments[0];
    if (!payment || payment.provider !== PaymentProvider.RAZORPAY) {
      throw new AppError('Razorpay payment record not found for order', 'BAD_USER_INPUT');
    }
    if (payment.status === PaymentStatus.PAID) {
      throw new AppError('Order is already paid', 'CONFLICT');
    }

    const amountPaise = toIntegerPaise(Number(order.grandTotal));

    // Idempotent reuse if provider order already created for this payment
    if (payment.providerOrderId) {
      return {
        keyId: gateway.keyId,
        providerOrderId: payment.providerOrderId,
        amountPaise: payment.amountPaise ?? amountPaise,
        currency: payment.currency,
        orderId: order.id,
        orderNumber: order.orderNumber,
      };
    }

    const gwOrder = await gateway.createOrder({
      amountPaise,
      currency: 'INR',
      receipt: order.orderNumber,
      notes: { orderId: order.id },
    });

    await prisma.payment.update({
      where: { id: payment.id },
      data: {
        providerOrderId: gwOrder.providerOrderId,
        amountPaise: gwOrder.amountPaise,
        currency: gwOrder.currency,
        transactionRef: gwOrder.providerOrderId,
      },
    });

    return {
      keyId: gateway.keyId,
      providerOrderId: gwOrder.providerOrderId,
      amountPaise: gwOrder.amountPaise,
      currency: gwOrder.currency,
      orderId: order.id,
      orderNumber: order.orderNumber,
    };
  }

  async verifyRazorpayCheckoutPayment(
    userId: string,
    input: {
      orderId: string;
      razorpayPaymentId: string;
      razorpaySignature: string;
    },
    gateway: GatewayProvider = createGatewayProvider(),
  ) {
    if (!input.razorpayPaymentId || !input.razorpaySignature) {
      throw new AppError('Payment verification details are required', 'BAD_USER_INPUT');
    }

    const order = await prisma.order.findFirst({
      where: { id: input.orderId, userId },
      include: { payments: { orderBy: { createdAt: 'desc' }, take: 1 } },
    });
    if (!order) {
      throw new AppError('Order not found', 'NOT_FOUND');
    }

    const payment = order.payments[0];
    if (!payment || payment.provider !== PaymentProvider.RAZORPAY || !payment.providerOrderId) {
      throw new AppError('Razorpay order has not been initialized', 'BAD_USER_INPUT');
    }

    if (payment.status === PaymentStatus.PAID) {
      return order;
    }

    const isValid = gateway.verifyCheckoutSignature({
      providerOrderId: payment.providerOrderId,
      providerPaymentId: input.razorpayPaymentId,
      signature: input.razorpaySignature,
    });

    if (!isValid) {
      await prisma.auditLog.create({
        data: {
          actorId: userId,
          action: 'PAYMENT_SIGNATURE_FAILED',
          entityType: 'Payment',
          entityId: payment.id,
          metadata: { orderId: order.id },
        },
      });
      throw new AppError('Payment signature verification failed', 'FORBIDDEN');
    }

    return prisma.$transaction(async (tx) => {
      await this.transitionPaymentStatusTx(tx, {
        paymentId: payment.id,
        nextStatus: PaymentStatus.PAID,
        providerRef: input.razorpayPaymentId,
        providerPaymentId: input.razorpayPaymentId,
        note: 'Verified Razorpay checkout signature',
      });

      const updatedOrder =
        order.status === OrderStatus.PENDING
          ? await tx.order.update({
              where: { id: order.id },
              data: { status: OrderStatus.CONFIRMED },
            })
          : order;

      await tx.auditLog.create({
        data: {
          actorId: userId,
          action: 'PAYMENT_CAPTURED_VERIFIED',
          entityType: 'Payment',
          entityId: payment.id,
          metadata: {
            orderId: order.id,
            providerOrderId: payment.providerOrderId,
            providerPaymentId: input.razorpayPaymentId,
          },
        },
      });

      return updatedOrder;
    });
  }

  async handleRazorpayWebhookEvent(params: {
    eventId: string;
    eventType: string;
    payload: Record<string, unknown>;
  }) {
    return prisma.$transaction(async (tx) => {
      const existingEvent = await tx.paymentWebhookEvent.findUnique({
        where: { eventId: params.eventId },
      });
      if (existingEvent) {
        return { duplicate: true, processed: false };
      }

      await tx.paymentWebhookEvent.create({
        data: {
          provider: 'RAZORPAY',
          eventId: params.eventId,
          eventType: params.eventType,
          payload: params.payload as Prisma.InputJsonValue,
        },
      });

      const paymentEntity = (
        params.payload.payload as
          | { payment?: { entity?: Record<string, unknown> }; refund?: { entity?: Record<string, unknown> } }
          | undefined
      )?.payment?.entity;

      const refundEntity = (
        params.payload.payload as { refund?: { entity?: Record<string, unknown> } } | undefined
      )?.refund?.entity;

      const providerOrderId =
        typeof paymentEntity?.order_id === 'string' ? paymentEntity.order_id : undefined;
      const providerPaymentId =
        typeof paymentEntity?.id === 'string'
          ? paymentEntity.id
          : typeof refundEntity?.payment_id === 'string'
            ? refundEntity.payment_id
            : undefined;

      const payment = await tx.payment.findFirst({
        where: {
          OR: [
            ...(providerOrderId ? [{ providerOrderId }] : []),
            ...(providerPaymentId ? [{ providerPaymentId }] : []),
          ],
        },
        include: { order: true },
      });

      if (!payment) {
        return { duplicate: false, processed: false };
      }

      if (params.eventType === 'payment.authorized') {
        if (payment.status === PaymentStatus.PENDING || payment.status === PaymentStatus.PROCESSING) {
          await this.transitionPaymentStatusTx(tx, {
            paymentId: payment.id,
            nextStatus: PaymentStatus.AUTHORIZED,
            providerPaymentId,
            note: 'Webhook payment.authorized (awaiting capture)',
          });
        }
      } else if (params.eventType === 'payment.captured' || params.eventType === 'order.paid') {
        const entityAmount = typeof paymentEntity?.amount === 'number' ? paymentEntity.amount : null;
        const entityCurrency = typeof paymentEntity?.currency === 'string' ? paymentEntity.currency : null;
        if (entityAmount !== null && payment.amountPaise !== null && entityAmount !== payment.amountPaise) {
          throw new AppError('Webhook amount mismatch detected', 'CONFLICT');
        }
        if (entityCurrency && entityCurrency !== payment.currency) {
          throw new AppError('Webhook currency mismatch detected', 'CONFLICT');
        }

        if (payment.status !== PaymentStatus.PAID) {
          await this.transitionPaymentStatusTx(tx, {
            paymentId: payment.id,
            nextStatus: PaymentStatus.PAID,
            providerRef: providerPaymentId,
            providerPaymentId,
            note: `Webhook ${params.eventType}`,
          });
        }
        if (payment.order.status === OrderStatus.PENDING) {
          await tx.order.update({
            where: { id: payment.orderId },
            data: { status: OrderStatus.CONFIRMED },
          });
        }
      } else if (params.eventType === 'payment.failed') {
        if (payment.status === PaymentStatus.PENDING || payment.status === PaymentStatus.PROCESSING || payment.status === PaymentStatus.AUTHORIZED) {
          await this.transitionPaymentStatusTx(tx, {
            paymentId: payment.id,
            nextStatus: PaymentStatus.FAILED,
            providerPaymentId,
            note: 'Webhook payment.failed',
          });
        }
      } else if (params.eventType === 'refund.processed') {
        const refundPaise = typeof refundEntity?.amount === 'number' ? refundEntity.amount : 0;
        const totalPaise = payment.amountPaise ?? toIntegerPaise(Number(payment.amount));
        const nextStatus =
          refundPaise > 0 && refundPaise < totalPaise
            ? PaymentStatus.PARTIALLY_REFUNDED
            : PaymentStatus.REFUNDED;
        if (payment.status === PaymentStatus.PAID || payment.status === PaymentStatus.REFUND_PENDING) {
          await this.transitionPaymentStatusTx(tx, {
            paymentId: payment.id,
            nextStatus,
            note: 'Webhook refund.processed',
          });
        }
      } else if (params.eventType === 'refund.failed') {
        if (payment.status === PaymentStatus.REFUND_PENDING) {
          await this.transitionPaymentStatusTx(tx, {
            paymentId: payment.id,
            nextStatus: PaymentStatus.PAID,
            note: 'Webhook refund.failed — reverted to PAID',
          });
        }
      }

      return { duplicate: false, processed: true };
    });
  }

  async processRazorpayRefund(
    actor: AuthUser,
    paymentId: string,
    amountInr?: number,
    reason?: string,
    gateway: GatewayProvider = createGatewayProvider(),
    idempotencyKey?: string,
  ) {
    requirePermission(actor, PermissionKey.ORDER_MANAGE);

    const payment = await prisma.payment.findUnique({ where: { id: paymentId } });
    if (!payment) {
      throw new AppError('Payment not found', 'NOT_FOUND');
    }

    const meta = (payment.metadata as Record<string, unknown> | null) ?? {};
    const processedRefundKeys = Array.isArray(meta.refundIdempotencyKeys)
      ? (meta.refundIdempotencyKeys as string[])
      : [];

    if (idempotencyKey && processedRefundKeys.includes(idempotencyKey)) {
      return payment;
    }

    if (
      payment.status !== PaymentStatus.PAID &&
      payment.status !== PaymentStatus.PARTIALLY_REFUNDED
    ) {
      throw new AppError('Only captured payments can be refunded', 'BAD_USER_INPUT');
    }
    if (!payment.providerPaymentId) {
      throw new AppError('Missing providerPaymentId for gateway refund', 'BAD_USER_INPUT');
    }

    const totalPaise = payment.amountPaise ?? toIntegerPaise(Number(payment.amount));
    const alreadyRefundedPaise = Math.round(Number(payment.refundedAmount) * 100);
    const remainingPaise = totalPaise - alreadyRefundedPaise;
    const requestedPaise =
      amountInr !== undefined ? toIntegerPaise(amountInr) : remainingPaise;

    if (requestedPaise <= 0 || requestedPaise > remainingPaise) {
      throw new AppError('Refund amount exceeds remaining refundable balance', 'BAD_USER_INPUT');
    }

    const gwRefund = await gateway.createRefund({
      providerPaymentId: payment.providerPaymentId,
      amountPaise: requestedPaise,
      notes: { reason: reason ?? 'Admin initiated refund', paymentId: payment.id },
    });

    const newRefundedPaise = alreadyRefundedPaise + requestedPaise;
    const nextStatus =
      newRefundedPaise >= totalPaise
        ? PaymentStatus.REFUNDED
        : PaymentStatus.PARTIALLY_REFUNDED;

    const nextKeys = idempotencyKey
      ? Array.from(new Set([...processedRefundKeys, idempotencyKey]))
      : processedRefundKeys;

    return prisma.$transaction(async (tx) => {
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          refundedAmount: newRefundedPaise / 100,
          metadata: { ...meta, refundIdempotencyKeys: nextKeys } as Prisma.InputJsonValue,
        },
      });

      const updated = await this.transitionPaymentStatusTx(tx, {
        paymentId: payment.id,
        nextStatus,
        providerRef: gwRefund.providerRefundId,
        note: reason ?? `Refund processed (${gwRefund.providerRefundId})`,
      });

      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: 'PAYMENT_REFUNDED',
          entityType: 'Payment',
          entityId: payment.id,
          metadata: {
            providerRefundId: gwRefund.providerRefundId,
            requestedPaise,
            nextStatus,
          },
        },
      });

      return updated;
    });
  }

  async reconcilePayments(
    actor: AuthUser,
    verifyWithGateway = false,
    gateway: GatewayProvider = createGatewayProvider(),
  ) {
    requirePermission(actor, PermissionKey.ANALYTICS_READ);

    const payments = await prisma.payment.findMany({
      include: { order: true, transactions: true },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });

    const results = [];
    for (const p of payments) {
      const issues: string[] = [];
      const orderPaise = toIntegerPaise(Number(p.order.grandTotal));
      const paymentPaise = p.amountPaise ?? toIntegerPaise(Number(p.amount));

      if (orderPaise !== paymentPaise) {
        issues.push(`AMOUNT_MISMATCH: order=${orderPaise} vs payment=${paymentPaise}`);
      }
      if (p.provider === PaymentProvider.RAZORPAY && p.currency !== 'INR') {
        issues.push(`CURRENCY_MISMATCH: ${p.currency}`);
      }
      if (p.status === PaymentStatus.AUTHORIZED && p.order.status === OrderStatus.CONFIRMED) {
        issues.push('AUTHORIZED_NOT_CAPTURED');
      }
      if (p.transactions.length === 0) {
        issues.push('MISSING_TRANSACTION_HISTORY');
      }

      if (verifyWithGateway && p.provider === PaymentProvider.RAZORPAY && p.providerPaymentId) {
        try {
          const remote = await gateway.fetchPayment(p.providerPaymentId);
          if (remote.amountPaise !== paymentPaise) {
            issues.push(`GATEWAY_AMOUNT_MISMATCH: remote=${remote.amountPaise} vs local=${paymentPaise}`);
          }
          if (remote.currency !== p.currency) {
            issues.push(`GATEWAY_CURRENCY_MISMATCH: ${remote.currency}`);
          }
          if (p.status === PaymentStatus.PAID && remote.status !== 'captured') {
            issues.push(`GATEWAY_STATUS_MISMATCH: remote=${remote.status}`);
          }
        } catch {
          issues.push('GATEWAY_FETCH_FAILED');
        }
      }

      results.push({
        paymentId: p.id,
        orderId: p.orderId,
        orderNumber: p.order.orderNumber,
        provider: p.provider,
        status: p.status,
        amountPaise: paymentPaise,
        currency: p.currency,
        consistent: issues.length === 0,
        issues,
      });
    }
    return results;
  }
}

export const paymentService = new PaymentService();
