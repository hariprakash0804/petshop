import crypto from 'crypto';
import request from 'supertest';
import { Express } from 'express';
import { ApolloServer } from '@apollo/server';
import { RoleName } from '@petshop/shared';
import { createApp, GraphQLContext } from '../src/app';
import { prisma } from '../src/database/prisma';
import { signAccessToken } from '../src/utils/crypto';

jest.setTimeout(30000);

describe('Shopping Cart, Wishlist & Account PostgreSQL Integration Tests', () => {
  let app: Express;
  let apolloServer: ApolloServer<GraphQLContext>;

  const userAId = '22222222-2222-4222-8222-222222222221';
  const userBId = '22222222-2222-4222-8222-222222222222';
  const guestSessionId = crypto.randomUUID();

  const tokenA = signAccessToken({
    sub: userAId,
    email: 'shopper-a@petshop.local',
    roles: [RoleName.CUSTOMER],
    permissions: [],
  });

  const tokenB = signAccessToken({
    sub: userBId,
    email: 'shopper-b@petshop.local',
    roles: [RoleName.CUSTOMER],
    permissions: [],
  });

  let seededVariantId: string;
  let seededProductId: string;

  beforeAll(async () => {
    await prisma.user.upsert({
      where: { id: userAId },
      update: {},
      create: {
        id: userAId,
        email: 'shopper-a@petshop.local',
        passwordHash: 'test-hash',
        firstName: 'Shopper',
        lastName: 'Alpha',
      },
    });
    await prisma.user.upsert({
      where: { id: userBId },
      update: {},
      create: {
        id: userBId,
        email: 'shopper-b@petshop.local',
        passwordHash: 'test-hash',
        firstName: 'Shopper',
        lastName: 'Beta',
      },
    });

    const variant = await prisma.productVariant.findFirst({
      where: { isActive: true, inventory: { quantity: { gte: 10 } } },
      include: { product: true },
    });
    if (!variant) {
      throw new Error('Seeded product variant with stock >= 10 not found');
    }
    seededVariantId = variant.id;
    seededProductId = variant.productId;

    const created = await createApp();
    app = created.app;
    apolloServer = created.apolloServer;
  });

  afterAll(async () => {
    await prisma.cart.deleteMany({
      where: { OR: [{ userId: userAId }, { userId: userBId }, { sessionId: guestSessionId }] },
    });
    await prisma.wishlist.deleteMany({ where: { userId: { in: [userAId, userBId] } } });
    await prisma.address.deleteMany({ where: { userId: { in: [userAId, userBId] } } });
    await prisma.newsletterSubscriber.deleteMany({
      where: { email: 'newsletter-test@petshop.local' },
    });
    await prisma.user.deleteMany({ where: { id: { in: [userAId, userBId] } } });
    if (apolloServer) {
      await apolloServer.stop();
    }
    await prisma.$disconnect();
  });

  it('supports guest cart, rejects excess stock, and merges into authenticated cart', async () => {
    // 1. Guest adds 2 units
    const guestAdd = await request(app)
      .post('/graphql')
      .set('x-guest-cart-id', guestSessionId)
      .send({
        query: `mutation { addToCart(variantId: "${seededVariantId}", quantity: 2) { itemCount subtotal } }`,
      });
    expect(guestAdd.body.errors).toBeUndefined();
    expect(guestAdd.body.data.addToCart.itemCount).toBe(2);

    // 2. Rejects quantity exceeding stock
    const excessRes = await request(app)
      .post('/graphql')
      .set('x-guest-cart-id', guestSessionId)
      .send({
        query: `mutation { addToCart(variantId: "${seededVariantId}", quantity: 50) { itemCount } }`,
      });
    expect(excessRes.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');

    // 3. User A adds 1 unit to their cart, then merges guest cart -> total 3
    await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        query: `mutation { addToCart(variantId: "${seededVariantId}", quantity: 1) { itemCount } }`,
      });

    const mergeRes = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('x-guest-cart-id', guestSessionId)
      .send({
        query: `mutation { mergeGuestCart(items: []) { itemCount items { quantity } } }`,
      });
    expect(mergeRes.body.errors).toBeUndefined();
    expect(mergeRes.body.data.mergeGuestCart.itemCount).toBe(3);
  });

  it('manages wishlist without duplicates and moves item to cart', async () => {
    const add1 = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        query: `mutation { addToWishlist(productId: "${seededProductId}") { productId } }`,
      });
    expect(add1.body.data.addToWishlist).toHaveLength(1);

    // Duplicate add stays length 1
    const add2 = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        query: `mutation { addToWishlist(productId: "${seededProductId}") { productId } }`,
      });
    expect(add2.body.data.addToWishlist).toHaveLength(1);

    // Move to cart removes from wishlist
    const moveRes = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        query: `mutation { moveWishlistItemToCart(productId: "${seededProductId}") { productId } }`,
      });
    expect(moveRes.body.errors).toBeUndefined();
    expect(moveRes.body.data.moveWishlistItemToCart).toHaveLength(0);
  });

  it('validates Indian PIN codes and enforces address ownership (IDOR prevention)', async () => {
    const invalidPin = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        query: `mutation {
          createAddress(input: {
            recipient: "Shopper Alpha"
            phone: "9876543210"
            streetLine1: "12 MG Road"
            city: "Bengaluru"
            state: "Karnataka"
            postalCode: "012345"
            country: "IN"
          }) { id }
        }`,
      });
    expect(invalidPin.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');

    const validAddr = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        query: `mutation {
          createAddress(input: {
            recipient: "Shopper Alpha"
            phone: "9876543210"
            streetLine1: "12 MG Road"
            city: "Bengaluru"
            state: "Karnataka"
            postalCode: "560001"
            country: "IN"
          }) { id isDefault }
        }`,
      });
    expect(validAddr.body.errors).toBeUndefined();
    const addressId = validAddr.body.data.createAddress.id as string;
    expect(validAddr.body.data.createAddress.isDefault).toBe(true);

    // User B cannot delete User A's address
    const idorAttempt = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({
        query: `mutation { deleteAddress(id: "${addressId}") }`,
      });
    expect(idorAttempt.body.errors[0].extensions.code).toBe('NOT_FOUND');

    // Newsletter subscription
    const newsRes = await request(app)
      .post('/graphql')
      .send({
        query: `mutation { subscribeNewsletter(email: "newsletter-test@petshop.local") }`,
      });
    expect(newsRes.body.data.subscribeNewsletter).toBe(true);
  });
});
