import crypto from 'crypto';
import request from 'supertest';
import { OrderStatus, PaymentProvider, PaymentStatus } from '@prisma/client';
import { PermissionKey, RoleName } from '@petshop/shared';
import { createApp } from '../src/app';
import { prisma } from '../src/database/prisma';
import { paymentService } from '../src/modules/payments/payment.service';
import {
  MockPaymentProvider,
  RazorpayPaymentProvider,
  toIntegerPaise,
} from '../src/modules/payments/razorpay.provider';

describe('Phase 9.6 Razorpay Payment Gateway, Webhooks, Refunds & Reconciliation', () => {
  const customerId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
  const otherUserId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
  const adminActor = {
    id: customerId,
    email: 'rzp-admin@petshop.local',
    roles: [RoleName.ADMIN],
    permissions: [PermissionKey.ORDER_MANAGE, PermissionKey.ANALYTICS_READ],
  };

  let createdOrderIds: string[] = [];

  beforeAll(async () => {
    for (const u of [
      { id: customerId, email: 'rzp-cust@petshop.local', firstName: 'Rzp', lastName: 'Customer' },
      { id: otherUserId, email: 'rzp-other@petshop.local', firstName: 'Rzp', lastName: 'Other' },
    ]) {
      await prisma.user.upsert({
        where: { id: u.id },
        update: {},
        create: { ...u, passwordHash: 'test-hash' },
      });
    }
  });

  afterAll(async () => {
    await prisma.paymentWebhookEvent.deleteMany({
      where: { eventId: { startsWith: 'evt_test_' } },
    });
    if (createdOrderIds.length > 0) {
      await prisma.paymentTransaction.deleteMany({
        where: { payment: { orderId: { in: createdOrderIds } } },
      });
      await prisma.payment.deleteMany({ where: { orderId: { in: createdOrderIds } } });
      await prisma.order.deleteMany({ where: { id: { in: createdOrderIds } } });
    }
    await prisma.auditLog.deleteMany({ where: { actorId: { in: [customerId, otherUserId] } } });
    await prisma.user.deleteMany({ where: { id: { in: [customerId, otherUserId] } } });
    await prisma.$disconnect();
  });

  async function createPendingRazorpayOrder(amountInr = 499.5) {
    const order = await prisma.order.create({
      data: {
        orderNumber: `PS-RZP-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        userId: customerId,
        status: OrderStatus.PENDING,
        paymentMethod: PaymentProvider.RAZORPAY,
        subtotal: amountInr,
        grandTotal: amountInr,
        shippingAddressSnapshot: { city: 'Chennai', state: 'Tamil Nadu', postalCode: '600001' },
      },
    });
    createdOrderIds.push(order.id);

    const payment = await prisma.$transaction((tx) =>
      paymentService.createPaymentTx(tx, {
        orderId: order.id,
        provider: PaymentProvider.RAZORPAY,
        amount: amountInr,
        idempotencyKey: `idem-${order.id}`,
      }),
    );

    return { order, payment };
  }

  it('converts INR to integer paise and rejects zero/negative amounts', () => {
    expect(toIntegerPaise(499.5)).toBe(49950);
    expect(toIntegerPaise(100)).toBe(10000);
    expect(() => toIntegerPaise(0)).toThrow();
    expect(() => toIntegerPaise(-50)).toThrow();
  });

  it('handles Razorpay HTTP provider success, timeout, auth failure, and invalid response via mocked fetch', async () => {
    const origFetch = global.fetch;
    try {
      const provider = new RazorpayPaymentProvider({
        keyId: 'rzp_test_key',
        keySecret: 'rzp_test_secret_123456',
        webhookSecret: 'wh_secret',
        timeoutMs: 200,
      });

      // Success
      global.fetch = jest.fn(async () =>
        new Response(
          JSON.stringify({ id: 'order_rzp_1', amount: 49950, currency: 'INR', status: 'created' }),
          { status: 200 },
        ),
      ) as unknown as typeof fetch;

      const created = await provider.createOrder({
        amountPaise: 49950,
        currency: 'INR',
        receipt: 'PS-1',
      });
      expect(created.providerOrderId).toBe('order_rzp_1');

      // Auth failure (401)
      global.fetch = jest.fn(async () => new Response('Unauthorized', { status: 401 })) as unknown as typeof fetch;
      await expect(
        provider.createOrder({ amountPaise: 1000, currency: 'INR', receipt: 'PS-2' }),
      ).rejects.toThrow('Payment gateway request failed');

      // Invalid response payload
      global.fetch = jest.fn(async () =>
        new Response(JSON.stringify({ unexpected: true }), { status: 200 }),
      ) as unknown as typeof fetch;
      await expect(
        provider.createOrder({ amountPaise: 1000, currency: 'INR', receipt: 'PS-3' }),
      ).rejects.toThrow('Invalid response from payment gateway');

      // Timeout / network abort
      global.fetch = jest.fn(async () => {
        throw new Error('network timeout');
      }) as unknown as typeof fetch;
      await expect(
        provider.createOrder({ amountPaise: 1000, currency: 'INR', receipt: 'PS-4' }),
      ).rejects.toThrow('Payment gateway temporarily unavailable');
    } finally {
      global.fetch = origFetch;
    }
  });

  it('creates idempotent server-side Razorpay order, enforces ownership, and verifies HMAC-SHA256 signatures', async () => {
    const { order } = await createPendingRazorpayOrder(499.5);
    const mockGateway = new MockPaymentProvider('secret_test_key_32_chars_minimum');

    // Cross-user access blocked
    await expect(
      paymentService.createRazorpayOrderForCustomer(otherUserId, order.id, mockGateway),
    ).rejects.toThrow('Order not found');

    // Idempotent order creation
    const first = await paymentService.createRazorpayOrderForCustomer(customerId, order.id, mockGateway);
    const second = await paymentService.createRazorpayOrderForCustomer(customerId, order.id, mockGateway);
    expect(first.providerOrderId).toBe(second.providerOrderId);
    expect(first.amountPaise).toBe(49950);
    expect(first.currency).toBe('INR');

    // Invalid signature rejected
    await expect(
      paymentService.verifyRazorpayCheckoutPayment(
        customerId,
        {
          orderId: order.id,
          razorpayPaymentId: 'pay_test_123',
          razorpaySignature: '0'.repeat(64),
        },
        mockGateway,
      ),
    ).rejects.toThrow('Payment signature verification failed');

    // Valid signature captures and confirms order
    const validSig = crypto
      .createHmac('sha256', 'secret_test_key_32_chars_minimum')
      .update(`${first.providerOrderId}|pay_test_123`)
      .digest('hex');

    const verifiedOrder = await paymentService.verifyRazorpayCheckoutPayment(
      customerId,
      {
        orderId: order.id,
        razorpayPaymentId: 'pay_test_123',
        razorpaySignature: validSig,
      },
      mockGateway,
    );
    expect(verifiedOrder.status).toBe(OrderStatus.CONFIRMED);

    // Cannot move PAID backwards to PENDING
    const payment = await prisma.payment.findFirstOrThrow({ where: { orderId: order.id } });
    await expect(
      paymentService.transitionPaymentStatus({
        paymentId: payment.id,
        nextStatus: PaymentStatus.PENDING,
      }),
    ).rejects.toThrow('Invalid payment status transition');
  });

  it('processes webhook signature verification, deduplicates events, detects amount mismatch, and handles out-of-order capture', async () => {
    const { order } = await createPendingRazorpayOrder(250);
    const mockGateway = new MockPaymentProvider('secret_test_key_32_chars_minimum', 'wh_secret_test');
    const rzpOrder = await paymentService.createRazorpayOrderForCustomer(customerId, order.id, mockGateway);

    // Out-of-order capture webhook (without payment.authorized first)
    const eventId = `evt_test_cap_${Date.now()}`;
    const first = await paymentService.handleRazorpayWebhookEvent({
      eventId,
      eventType: 'payment.captured',
      payload: {
        id: eventId,
        event: 'payment.captured',
        payload: {
          payment: {
            entity: {
              id: `pay_wh_${Date.now()}`,
              order_id: rzpOrder.providerOrderId,
              amount: 25000,
              currency: 'INR',
            },
          },
        },
      },
    });
    expect(first.duplicate).toBe(false);
    expect(first.processed).toBe(true);

    // Duplicate webhook is ignored idempotently
    const dup = await paymentService.handleRazorpayWebhookEvent({
      eventId,
      eventType: 'payment.captured',
      payload: { id: eventId, event: 'payment.captured' },
    });
    expect(dup.duplicate).toBe(true);

    // Failed webhook (amount mismatch) rolls back PaymentWebhookEvent so it remains retryable
    const badAmtEventId = `evt_test_badamt_${Date.now()}`;
    await expect(
      paymentService.handleRazorpayWebhookEvent({
        eventId: badAmtEventId,
        eventType: 'payment.captured',
        payload: {
          id: badAmtEventId,
          event: 'payment.captured',
          payload: {
            payment: {
              entity: {
                id: `pay_badamt_${Date.now()}`,
                order_id: rzpOrder.providerOrderId,
                amount: 99999,
                currency: 'INR',
              },
            },
          },
        },
      }),
    ).rejects.toThrow('Webhook amount mismatch detected');
    const rolledBackEvent = await prisma.paymentWebhookEvent.findUnique({
      where: { eventId: badAmtEventId },
    });
    expect(rolledBackEvent).toBeNull();

    // Webhook HTTP route rejects missing/invalid signature & malformed body
    const { app, apolloServer } = await createApp();
    try {
      const noSig = await request(app).post('/api/webhooks/razorpay').send({});
      expect(noSig.status).toBe(401);

      const badSig = await request(app)
        .post('/api/webhooks/razorpay')
        .set('X-Razorpay-Signature', 'invalid')
        .set('Content-Type', 'application/json')
        .send(Buffer.from('{"id":"evt_1"}'));
      expect(badSig.status).toBe(401);
    } finally {
      await apolloServer.stop();
    }
  });

  it('enforces partial/full refund limits and runs payment reconciliation', async () => {
    const { order } = await createPendingRazorpayOrder(300);
    const mockGateway = new MockPaymentProvider('secret_test_key_32_chars_minimum');
    const rzpOrder = await paymentService.createRazorpayOrderForCustomer(customerId, order.id, mockGateway);

    const sig = crypto
      .createHmac('sha256', 'secret_test_key_32_chars_minimum')
      .update(`${rzpOrder.providerOrderId}|pay_ref_${order.id.slice(0, 6)}`)
      .digest('hex');

    await paymentService.verifyRazorpayCheckoutPayment(
      customerId,
      {
        orderId: order.id,
        razorpayPaymentId: `pay_ref_${order.id.slice(0, 6)}`,
        razorpaySignature: sig,
      },
      mockGateway,
    );

    const payment = await prisma.payment.findFirstOrThrow({ where: { orderId: order.id } });

    // Partial refund 100 INR with operation idempotency key
    const refundKey = `rfnd-idem-${order.id}`;
    const createRefundSpy = jest.spyOn(mockGateway, 'createRefund');
    const partial = await paymentService.processRazorpayRefund(
      adminActor,
      payment.id,
      100,
      'Partial item return',
      mockGateway,
      refundKey,
    );
    expect(partial.status).toBe(PaymentStatus.PARTIALLY_REFUNDED);

    // Repeated request with same idempotencyKey does NOT call gateway.createRefund again
    const repeated = await paymentService.processRazorpayRefund(
      adminActor,
      payment.id,
      100,
      'Partial item return',
      mockGateway,
      refundKey,
    );
    expect(repeated.id).toBe(payment.id);
    expect(createRefundSpy).toHaveBeenCalledTimes(1);

    // Exceeding remaining 200 INR rejected
    await expect(
      paymentService.processRazorpayRefund(adminActor, payment.id, 250, 'Too much', mockGateway),
    ).rejects.toThrow('Refund amount exceeds remaining refundable balance');

    // Remaining 200 INR completes full refund
    const full = await paymentService.processRazorpayRefund(
      adminActor,
      payment.id,
      200,
      'Remaining refund',
      mockGateway,
    );
    expect(full.status).toBe(PaymentStatus.REFUNDED);

    const recon = await paymentService.reconcilePayments(adminActor);
    const item = recon.find((r) => r.paymentId === payment.id);
    expect(item?.consistent).toBe(true);
  });
});
