import crypto from 'crypto';
import request from 'supertest';
import { Express } from 'express';
import { ApolloServer } from '@apollo/server';
import { PermissionKey, RoleName } from '@petshop/shared';
import { createApp, GraphQLContext } from '../src/app';
import { prisma } from '../src/database/prisma';
import { signAccessToken } from '../src/utils/crypto';

jest.setTimeout(30000);

describe('Checkout, Pricing, Concurrency, Payments & Orders Integration Tests', () => {
  let app: Express;
  let apolloServer: ApolloServer<GraphQLContext>;

  const custAId = '33333333-3333-4333-8333-333333333331';
  const custBId = '33333333-3333-4333-8333-333333333332';
  const adminId = '33333333-3333-4333-8333-333333333333';

  const tokenA = signAccessToken({
    sub: custAId,
    email: 'checkout-a@petshop.local',
    roles: [RoleName.CUSTOMER],
    permissions: [],
  });
  const tokenB = signAccessToken({
    sub: custBId,
    email: 'checkout-b@petshop.local',
    roles: [RoleName.CUSTOMER],
    permissions: [],
  });
  const adminToken = signAccessToken({
    sub: adminId,
    email: 'checkout-admin@petshop.local',
    roles: [RoleName.ADMIN],
    permissions: [
      PermissionKey.ORDER_MANAGE,
      PermissionKey.COUPON_MANAGE,
      PermissionKey.INVENTORY_MANAGE,
    ],
  });

  let addressAId: string | undefined;
  let addressBId: string | undefined;
  let testProductId: string | undefined;
  let testVariantId: string | undefined;
  let activeCouponCode: string | undefined;
  let expiredCouponCode: string | undefined;
  const createdCouponCodes: string[] = [];

  beforeAll(async () => {
    for (const u of [
      { id: custAId, email: 'checkout-a@petshop.local', firstName: 'Cust', lastName: 'A' },
      { id: custBId, email: 'checkout-b@petshop.local', firstName: 'Cust', lastName: 'B' },
      { id: adminId, email: 'checkout-admin@petshop.local', firstName: 'Order', lastName: 'Admin' },
    ]) {
      await prisma.user.upsert({
        where: { id: u.id },
        update: {},
        create: { ...u, passwordHash: 'test-hash' },
      });
    }

    const addrA = await prisma.address.create({
      data: {
        userId: custAId,
        recipient: 'Cust A',
        phone: '9876543210',
        streetLine1: '100 Pet Street',
        city: 'Bengaluru',
        state: 'KA',
        postalCode: '560001',
        country: 'IN',
        isDefault: true,
      },
    });
    addressAId = addrA.id;

    const addrB = await prisma.address.create({
      data: {
        userId: custBId,
        recipient: 'Cust B',
        phone: '9876543211',
        streetLine1: '200 Pet Street',
        city: 'Bengaluru',
        state: 'KA',
        postalCode: '560002',
        country: 'IN',
        isDefault: true,
      },
    });
    addressBId = addrB.id;

    const cat = await prisma.category.findFirstOrThrow();
    const brand = await prisma.brand.findFirstOrThrow();
    const suffix = Date.now();

    const prod = await prisma.product.create({
      data: {
        name: `Concurrency Test Treat ${suffix}`,
        slug: `concurrency-test-treat-${suffix}`,
        sku: `CONC-${suffix}`,
        description: 'Test product for checkout & concurrency verification.',
        categoryId: cat.id,
        brandId: brand.id,
        basePrice: 100.0,
        isActive: true,
      },
    });
    testProductId = prod.id;

    const variant = await prisma.productVariant.create({
      data: {
        productId: prod.id,
        sku: `CONC-${suffix}-V1`,
        name: '1 kg Pack',
        price: 100.0,
        isActive: true,
      },
    });
    testVariantId = variant.id;

    await prisma.inventory.create({
      data: {
        variantId: variant.id,
        quantity: 5,
        lowStockThreshold: 2,
      },
    });

    activeCouponCode = `SAVE10_${suffix}`;
    expiredCouponCode = `OLD10_${suffix}`;

    await prisma.coupon.createMany({
      data: [
        {
          code: activeCouponCode,
          discountType: 'PERCENTAGE',
          discountValue: 10,
          minOrderValue: 50,
          usageLimit: 10,
          perCustomerLimit: 2,
          isActive: true,
        },
        {
          code: expiredCouponCode,
          discountType: 'FIXED',
          discountValue: 15,
          expiresAt: new Date(Date.now() - 86_400_000),
          isActive: true,
        },
      ],
    });
    createdCouponCodes.push(activeCouponCode, expiredCouponCode);

    const created = await createApp();
    app = created.app;
    apolloServer = created.apolloServer;
  });

  afterAll(async () => {
    try {
      const orders = await prisma.order.findMany({
        where: { userId: { in: [custAId, custBId] } },
        select: { id: true },
      });
      const orderIds = orders.map((o) => o.id);
      if (orderIds.length > 0) {
        await prisma.inventoryTransaction.deleteMany({ where: { referenceId: { in: orderIds } } });
        await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
      }
      const couponCodes = createdCouponCodes.filter((code): code is string => Boolean(code));
      if (couponCodes.length > 0) {
        await prisma.coupon.deleteMany({
          where: { code: { in: couponCodes } },
        });
      }
      await prisma.cart.deleteMany({ where: { userId: { in: [custAId, custBId] } } });
      await prisma.address.deleteMany({ where: { userId: { in: [custAId, custBId] } } });
      if (testProductId) {
        await prisma.product.deleteMany({ where: { id: testProductId } });
      }
      await prisma.notification.deleteMany({ where: { userId: { in: [custAId, custBId] } } });
      await prisma.auditLog.deleteMany({ where: { actorId: { in: [custAId, custBId, adminId] } } });
      await prisma.user.deleteMany({ where: { id: { in: [custAId, custBId, adminId] } } });
    } finally {
      if (apolloServer) {
        await apolloServer.stop();
      }
      await prisma.$disconnect();
    }
  });

  it('computes backend-authoritative pricing, rejects expired coupons, and places idempotent COD order', async () => {
    // Add 1 unit ($100) to Cust A cart
    await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ query: `mutation { addToCart(variantId: "${testVariantId}", quantity: 1) { itemCount } }` });

    // Expired coupon rejected
    const expRes = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        query: `{ previewCheckout(couponCode: "${expiredCouponCode}") { grandTotal } }`,
      });
    expect(expRes.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');

    // Valid 10% coupon on $100 -> $90 + 8% tax ($7.20) + $0 free shipping = $97.20
    const prevRes = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        query: `{ previewCheckout(couponCode: "${activeCouponCode}") { subtotal discountTotal taxTotal shippingTotal grandTotal } }`,
      });
    expect(prevRes.body.data.previewCheckout).toEqual({
      subtotal: 100,
      discountTotal: 10,
      taxTotal: 7.2,
      shippingTotal: 0,
      grandTotal: 97.2,
    });

    const idemKey = crypto.randomUUID();
    const orderRes1 = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        query: `mutation {
          placeOrder(input: {
            addressId: "${addressAId}"
            shippingMethod: STANDARD
            paymentMethod: COD
            couponCode: "${activeCouponCode}"
            idempotencyKey: "${idemKey}"
          }) { id orderNumber grandTotal status payments { status } }
        }`,
      });
    expect(orderRes1.body.errors).toBeUndefined();
    const orderId = orderRes1.body.data.placeOrder.id as string;
    expect(orderRes1.body.data.placeOrder.grandTotal).toBe(97.2);

    // Duplicate submission with same idempotencyKey returns same order without error or duplicate deduction
    const orderRes2 = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        query: `mutation {
          placeOrder(input: {
            addressId: "${addressAId}"
            shippingMethod: STANDARD
            paymentMethod: COD
            couponCode: "${activeCouponCode}"
            idempotencyKey: "${idemKey}"
          }) { id orderNumber }
        }`,
      });
    expect(orderRes2.body.data.placeOrder.id).toBe(orderId);

    // Customer B cannot access Customer A's order
    const idorRes = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ query: `{ myOrder(id: "${orderId}") { id } }` });
    expect(idorRes.body.errors[0].extensions.code).toBe('NOT_FOUND');

    // Customer A cancels order -> stock restored from 4 back to 5
    const cancelRes = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        query: `mutation { cancelOrder(orderId: "${orderId}", reason: "Changed mind") { status payments { status } } }`,
      });
    expect(cancelRes.body.data.cancelOrder.status).toBe('CANCELLED');
    expect(cancelRes.body.data.cancelOrder.payments[0].status).toBe('CANCELLED');

    const invAfterCancel = await prisma.inventory.findUniqueOrThrow({
      where: { variantId: testVariantId },
    });
    expect(invAfterCancel.quantity).toBe(5);
  });

  it('prevents overselling when two customers concurrently purchase the last available item', async () => {
    // Set stock to exactly 1
    await prisma.inventory.update({
      where: { variantId: testVariantId },
      data: { quantity: 1 },
    });

    await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ query: `mutation { addToCart(variantId: "${testVariantId}", quantity: 1) { itemCount } }` });
    await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ query: `mutation { addToCart(variantId: "${testVariantId}", quantity: 1) { itemCount } }` });

    const [resA, resB] = await Promise.all([
      request(app)
        .post('/graphql')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          query: `mutation { placeOrder(input: { addressId: "${addressAId}", idempotencyKey: "${crypto.randomUUID()}" }) { id } }`,
        }),
      request(app)
        .post('/graphql')
        .set('Authorization', `Bearer ${tokenB}`)
        .send({
          query: `mutation { placeOrder(input: { addressId: "${addressBId}", idempotencyKey: "${crypto.randomUUID()}" }) { id } }`,
        }),
    ]);

    const successes = [resA, resB].filter((r) => !r.body.errors);
    const failures = [resA, resB].filter((r) => Boolean(r.body.errors));

    expect(successes).toHaveLength(1);
    expect(failures).toHaveLength(1);

    const finalInv = await prisma.inventory.findUniqueOrThrow({
      where: { variantId: testVariantId },
    });
    expect(finalInv.quantity).toBe(0);
  });

  it('enforces order status transitions and return/restock workflow', async () => {
    await prisma.inventory.update({
      where: { variantId: testVariantId },
      data: { quantity: 5 },
    });

    await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ query: `mutation { addToCart(variantId: "${testVariantId}", quantity: 1) { itemCount } }` });

    const orderRes = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        query: `mutation { placeOrder(input: { addressId: "${addressAId}", idempotencyKey: "${crypto.randomUUID()}" }) { id } }`,
      });
    const orderId = orderRes.body.data.placeOrder.id as string;

    // Customer cannot call admin updateOrderStatus
    const custUpdate = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        query: `mutation { updateOrderStatus(orderId: "${orderId}", status: DELIVERED) { id } }`,
      });
    expect(custUpdate.body.errors[0].extensions.code).toBe('FORBIDDEN');

    // Admin transitions PENDING -> CONFIRMED -> PROCESSING -> SHIPPED -> DELIVERED
    for (const status of ['CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED']) {
      const upd = await request(app)
        .post('/graphql')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          query: `mutation { updateOrderStatus(orderId: "${orderId}", status: ${status}) { status payments { status } } }`,
        });
      expect(upd.body.errors).toBeUndefined();
      if (status === 'DELIVERED') {
        expect(upd.body.data.updateOrderStatus.payments[0].status).toBe('PAID');
      }
    }

    // Customer requests return -> Admin approves & restores inventory (4 -> 5)
    const retReq = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        query: `mutation { requestReturn(input: { orderId: "${orderId}", reason: "Damaged bag" }) { id status } }`,
      });
    const returnRequestId = retReq.body.data.requestReturn.id as string;

    const appRet = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        query: `mutation { approveReturn(returnRequestId: "${returnRequestId}", restoreInventory: true) { status refundStatus inventoryRestored } }`,
      });
    expect(appRet.body.data.approveReturn.inventoryRestored).toBe(true);
    expect(appRet.body.data.approveReturn.refundStatus).toBe('MANUAL_REFUND_INITIATED');

    const invAfterReturn = await prisma.inventory.findUniqueOrThrow({
      where: { variantId: testVariantId },
    });
    expect(invAfterReturn.quantity).toBe(5);
  });
});
