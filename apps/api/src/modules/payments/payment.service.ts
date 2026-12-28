import { PaymentProvider, PaymentStatus, Prisma } from '@prisma/client';
import { prisma } from '../../database/prisma';
import { AppError } from '../../common/errors';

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
      throw new AppError('Cash on Delivery is unavailable for orders above $2,500', 'BAD_USER_INPUT');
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

const VALID_PAYMENT_TRANSITIONS: Record<PaymentStatus, PaymentStatus[]> = {
  PENDING: ['PROCESSING', 'AUTHORIZED', 'PAID', 'FAILED', 'CANCELLED'],
  PROCESSING: ['AUTHORIZED', 'PAID', 'FAILED', 'CANCELLED'],
  AUTHORIZED: ['PAID', 'CANCELLED', 'FAILED'],
  PAID: ['REFUNDED', 'PARTIALLY_REFUNDED'],
  FAILED: ['PENDING', 'CANCELLED'],
  CANCELLED: [],
  REFUNDED: [],
  PARTIALLY_REFUNDED: ['REFUNDED'],
};

export class PaymentService {
  private readonly adapters: Record<PaymentProvider, PaymentAdapter> = {
    COD: new CodPaymentAdapter(),
    STRIPE_STUB: new StripeStubAdapter(),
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
    const payment = await tx.payment.create({
      data: {
        orderId: params.orderId,
        provider: params.provider,
        status,
        amount: params.amount,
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
      note?: string;
    },
  ) {
    const payment = await tx.payment.findUnique({ where: { id: params.paymentId } });
    if (!payment) {
      throw new AppError('Payment record not found', 'NOT_FOUND');
    }

    // Idempotent no-op if already in target status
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
}

export const paymentService = new PaymentService();
