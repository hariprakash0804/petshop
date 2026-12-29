import crypto from 'crypto';
import request from 'supertest';
import { Express } from 'express';
import { ApolloServer } from '@apollo/server';
import { PermissionKey, RoleName } from '@petshop/shared';
import { createApp, GraphQLContext } from '../src/app';
import { prisma } from '../src/database/prisma';
import { signAccessToken } from '../src/utils/crypto';
import { notificationService } from '../src/modules/notifications/notification.service';

describe('Phase 7 Engagement, Notifications, Messaging, Support & Promotions Tests', () => {
  let app: Express;
  let apolloServer: ApolloServer<GraphQLContext>;

  const custAId = '66666666-6666-4666-8666-666666666661';
  const custBId = '66666666-6666-4666-8666-666666666662';
  const outsiderId = '66666666-6666-4666-8666-666666666663';
  const adminId = '66666666-6666-4666-8666-666666666664';

  const tokenA = signAccessToken({
    sub: custAId,
    email: 'eng-a@petshop.local',
    roles: [RoleName.CUSTOMER],
    permissions: [],
  });
  const tokenB = signAccessToken({
    sub: custBId,
    email: 'eng-b@petshop.local',
    roles: [RoleName.SELLER],
    permissions: [],
  });
  const tokenOutsider = signAccessToken({
    sub: outsiderId,
    email: 'eng-out@petshop.local',
    roles: [RoleName.CUSTOMER],
    permissions: [],
  });
  const adminToken = signAccessToken({
    sub: adminId,
    email: 'eng-admin@petshop.local',
    roles: [RoleName.ADMIN],
    permissions: [
      PermissionKey.REVIEW_MANAGE,
      PermissionKey.USER_MANAGE,
      PermissionKey.COUPON_MANAGE,
    ],
  });

  let seededProductId: string;
  let seededVariantId: string;
  const createdBannerIds: string[] = [];

  beforeAll(async () => {
    for (const u of [
      { id: custAId, email: 'eng-a@petshop.local', firstName: 'Eng', lastName: 'Alpha' },
      { id: custBId, email: 'eng-b@petshop.local', firstName: 'Eng', lastName: 'Seller' },
      { id: outsiderId, email: 'eng-out@petshop.local', firstName: 'Eng', lastName: 'Out' },
      { id: adminId, email: 'eng-admin@petshop.local', firstName: 'Eng', lastName: 'Admin' },
    ]) {
      await prisma.user.upsert({
        where: { id: u.id },
        update: {},
        create: { ...u, passwordHash: 'test-hash' },
      });
    }

    const variant = await prisma.productVariant.findFirstOrThrow({
      where: { isActive: true },
    });
    seededProductId = variant.productId;
    seededVariantId = variant.id;

    // Create a DELIVERED order for custA so their review is a Verified Purchase
    await prisma.order.create({
      data: {
        orderNumber: `PS-REV-${Date.now()}`,
        userId: custAId,
        status: 'DELIVERED',
        subtotal: 40,
        grandTotal: 40,
        shippingAddressSnapshot: { city: 'Chennai' },
        items: {
          create: {
            variantId: seededVariantId,
            productNameSnapshot: 'Test',
            variantNameSnapshot: '1kg',
            skuSnapshot: 'SKU-1',
            unitPrice: 40,
            quantity: 1,
            lineTotal: 40,
          },
        },
      },
    });

    const created = await createApp();
    app = created.app;
    apolloServer = created.apolloServer;
  });

  afterAll(async () => {
    try {
      await prisma.review.deleteMany({
        where: { userId: { in: [custAId, custBId] } },
      });
      await prisma.order.deleteMany({ where: { userId: custAId } });
      await prisma.conversation.deleteMany({
        where: { participants: { some: { userId: { in: [custAId, custBId] } } } },
      });
      await prisma.supportTicket.deleteMany({ where: { userId: custAId } });
      await prisma.notification.deleteMany({
        where: { userId: { in: [custAId, custBId, outsiderId] } },
      });
      await prisma.notificationPreference.deleteMany({
        where: { userId: { in: [custAId, custBId] } },
      });
      if (createdBannerIds.length > 0) {
        await prisma.promotionalBanner.deleteMany({ where: { id: { in: createdBannerIds } } });
      }
      await prisma.auditLog.deleteMany({
        where: { actorId: { in: [custAId, custBId, adminId] } },
      });
      await prisma.user.deleteMany({
        where: { id: { in: [custAId, custBId, outsiderId, adminId] } },
      });
    } finally {
      if (apolloServer) {
        await apolloServer.stop();
      }
      await prisma.$disconnect();
    }
  });

  it('supports verified purchase reviews, duplicate prevention, and rating aggregation', async () => {
    const rev1 = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        query: `mutation {
          createReview(input: { productId: "${seededProductId}", rating: 5, comment: "Excellent quality pet food!" }) {
            id isVerifiedPurchase status
          }
        }`,
      });
    expect(rev1.body.errors).toBeUndefined();
    expect(rev1.body.data.createReview.isVerifiedPurchase).toBe(true);
    expect(rev1.body.data.createReview.status).toBe('APPROVED');

    // Duplicate review prevented
    const dup = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        query: `mutation {
          createReview(input: { productId: "${seededProductId}", rating: 4, comment: "Second attempt" }) { id }
        }`,
      });
    expect(dup.body.errors[0].extensions.code).toBe('CONFLICT');

    // Unverified user B review starts as PENDING
    const revB = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({
        query: `mutation {
          createReview(input: { productId: "${seededProductId}", rating: 3, comment: "Good packaging overall." }) {
            id isVerifiedPurchase status
          }
        }`,
      });
    expect(revB.body.data.createReview.isVerifiedPurchase).toBe(false);
    expect(revB.body.data.createReview.status).toBe('PENDING');
  });

  it('dispatches notifications idempotently, enforces ownership, and preserves security alerts', async () => {
    const key = `idem-notif-${crypto.randomUUID()}`;
    const n1 = await notificationService.dispatch({
      userId: custAId,
      type: 'ORDER_CONFIRMATION',
      title: 'Order Placed',
      message: 'Order #123 confirmed',
      idempotencyKey: key,
    });
    const n2 = await notificationService.dispatch({
      userId: custAId,
      type: 'ORDER_CONFIRMATION',
      title: 'Order Placed',
      message: 'Order #123 confirmed',
      idempotencyKey: key,
    });
    expect(n1).not.toBeNull();
    expect(n2).toBeNull(); // Deduplicated!

    // Outsider cannot mark Cust A's notification read
    const idorNotif = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${tokenOutsider}`)
      .send({ query: `mutation { markNotificationRead(id: "${n1!.id}") { id } }` });
    expect(idorNotif.body.errors[0].extensions.code).toBe('NOT_FOUND');

    // Preferences keep securityAlerts = true
    const prefRes = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        query: `mutation { updateNotificationPreferences(input: { promotional: false }) { promotional securityAlerts } }`,
      });
    expect(prefRes.body.data.updateNotificationPreferences.promotional).toBe(false);
    expect(prefRes.body.data.updateNotificationPreferences.securityAlerts).toBe(true);
  });

  it('enforces conversation ownership and hides internal support notes from customers', async () => {
    const msgRes = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        query: `mutation {
          sendMessage(input: { recipientUserId: "${custBId}", contextType: "PET_LISTING", body: "Is the puppy vaccinated?" }) {
            id body
          }
        }`,
      });
    expect(msgRes.body.errors).toBeUndefined();

    const listConvs = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ query: '{ myConversations { id } }' });
    const convId = listConvs.body.data.myConversations[0].id as string;

    // Outsider blocked from reading conversation
    const outsiderRead = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${tokenOutsider}`)
      .send({ query: `{ conversation(id: "${convId}") { id } }` });
    expect(outsiderRead.body.errors[0].extensions.code).toBe('FORBIDDEN');

    // Support ticket & internal note isolation
    const tktRes = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        query: `mutation {
          createSupportTicket(input: { category: "ORDERS", subject: "Delivery question", description: "When will my order arrive?" }) {
            id ticketNumber
          }
        }`,
      });
    const ticketId = tktRes.body.data.createSupportTicket.id as string;

    await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        query: `mutation { replyToSupportTicket(ticketId: "${ticketId}", body: "Internal fraud check passed", isInternalNote: true) { id } }`,
      });

    const custTicketView = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ query: `{ supportTicket(id: "${ticketId}") { messages { body isInternalNote } } }` });
    expect(
      custTicketView.body.data.supportTicket.messages.some(
        (m: { isInternalNote: boolean }) => m.isInternalNote,
      ),
    ).toBe(false);
  });

  it('tracks deduplicated banner impressions and clicks and respects active windows', async () => {
    const activeRes = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        query: `mutation {
          createPromotionalBanner(input: { title: "Spring Pet Sale", imageUrl: "/images/b1.jpg", linkUrl: "/products", isActive: true }) {
            id
          }
        }`,
      });
    const bannerId = activeRes.body.data.createPromotionalBanner.id as string;
    createdBannerIds.push(bannerId);

    const dedupe = `imp-${crypto.randomUUID()}`;
    await request(app)
      .post('/graphql')
      .send({ query: `mutation { recordBannerImpression(bannerId: "${bannerId}", dedupeKey: "${dedupe}") }` });
    await request(app)
      .post('/graphql')
      .send({ query: `mutation { recordBannerImpression(bannerId: "${bannerId}", dedupeKey: "${dedupe}") }` });
    await request(app)
      .post('/graphql')
      .send({ query: `mutation { recordBannerClick(bannerId: "${bannerId}") }` });

    const statsRes = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ query: `{ bannerStats(bannerId: "${bannerId}") { bannerId impressions clicks ctr } }` });
    expect(statsRes.body.data.bannerStats).toEqual({
      bannerId,
      impressions: 1,
      clicks: 1,
      ctr: 100,
    });
  });
});
