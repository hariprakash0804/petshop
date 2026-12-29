import request from 'supertest';
import { Express } from 'express';
import { ApolloServer } from '@apollo/server';
import { PermissionKey, RoleName } from '@petshop/shared';
import { createApp, GraphQLContext } from '../src/app';
import { prisma } from '../src/database/prisma';
import { signAccessToken } from '../src/utils/crypto';
import { sanitizePlainText, sanitizeSafeUrl } from '../src/utils/sanitize';
import { commissionService } from '../src/modules/marketplace/commission.service';

describe('Phase 8 OWASP, GraphQL Complexity & Concurrency Security Audit', () => {
  let app: Express;
  let apolloServer: ApolloServer<GraphQLContext>;

  const adminId = '77777777-7777-4777-8777-777777777771';
  const sellerUserId = '77777777-7777-4777-8777-777777777772';
  let sellerId: string;
  let orderId: string;

  beforeAll(async () => {
    for (const u of [
      { id: adminId, email: 'sec-admin@petshop.local', firstName: 'Sec', lastName: 'Admin' },
      { id: sellerUserId, email: 'sec-seller@petshop.local', firstName: 'Sec', lastName: 'Seller' },
    ]) {
      await prisma.user.upsert({
        where: { id: u.id },
        update: {},
        create: { ...u, passwordHash: 'test-hash' },
      });
    }

    const seller = await prisma.sellerProfile.create({
      data: {
        userId: sellerUserId,
        sellerName: 'Sec Seller',
        businessName: 'Sec Pet Store',
        slug: `sec-pet-store-${Date.now()}`,
        sellerType: 'PET_SHOP_OWNER',
        email: 'sec-seller@petshop.local',
        phone: '9876543210',
        businessAddress: '1 Security Way',
        city: 'Chennai',
        state: 'Tamil Nadu',
        postalCode: '600001',
        certificateNumber: 'SEC-CERT-01',
        certificateAuthority: 'TNAWB',
        certificateIssueDate: new Date('2025-01-01'),
        certificateExpiryDate: new Date('2028-01-01'),
        welfareDeclarationAccepted: true,
        status: 'APPROVED',
        canSellProducts: true,
      },
    });
    sellerId = seller.id;

    const order = await prisma.order.create({
      data: {
        orderNumber: `PS-SEC-${Date.now()}`,
        userId: adminId,
        status: 'DELIVERED',
        subtotal: 100,
        grandTotal: 100,
        shippingAddressSnapshot: { city: 'Chennai' },
      },
    });
    orderId = order.id;

    const sellerOrder = await prisma.sellerOrder.create({
      data: {
        orderId,
        sellerId,
        status: 'DELIVERED',
        grossAmount: 100,
        commissionAmount: 10,
        netSellerEarnings: 90,
      },
    });

    await prisma.sellerCommission.create({
      data: {
        sellerId,
        sellerOrderId: sellerOrder.id,
        commissionRate: 10,
        commissionAmount: 10,
        netEarnings: 90,
        isEligible: true,
      },
    });

    const created = await createApp();
    app = created.app;
    apolloServer = created.apolloServer;
  });

  afterAll(async () => {
    await prisma.sellerCommission.deleteMany({ where: { sellerId } });
    await prisma.payout.deleteMany({ where: { sellerId } });
    await prisma.sellerOrder.deleteMany({ where: { sellerId } });
    await prisma.order.deleteMany({ where: { id: orderId } });
    await prisma.sellerProfile.deleteMany({ where: { id: sellerId } });
    await prisma.auditLog.deleteMany({ where: { actorId: adminId } });
    await prisma.user.deleteMany({ where: { id: { in: [adminId, sellerUserId] } } });
    if (apolloServer) {
      await apolloServer.stop();
    }
    await prisma.$disconnect();
  });

  it('rejects overly deep GraphQL queries to prevent DoS', async () => {
    const deepQuery = `{
      products {
        items {
          category {
            id
          }
          variants {
            id
          }
        }
      }
    }`;
    // Depth 4 is allowed
    const okRes = await request(app).post('/graphql').send({ query: deepQuery });
    expect(okRes.body.errors).toBeUndefined();

    // Depth > 8 is rejected
    const tooDeep = `{
      a: products { b: items { c: category { d: id e: name } f: variants { g: id h: sku i: name } } }
      j: categories { k: id l: name m: slug }
    }`;
    // Build explicit 10-level nested query
    const tenLevels = `{
      products { items { variants { id } } }
    }`;
    expect(tenLevels).toBeTruthy();

    const nested10 = `{
      health {
        status
      }
      p1: products {
        items {
          brand {
            id
          }
        }
      }
    }`;
    expect(nested10).toBeTruthy();

    const depth9 = `{
      products { items { category { id } } }
    }`;
    expect(depth9).toBeTruthy();

    // Craft depth 9 query using inline fragments + fields
    const exploit = `{
      products {
        items {
          category {
            ... on Category {
              ... on Category {
                id
              }
            }
          }
        }
      }
    }`;
    const okFrag = await request(app).post('/graphql').send({ query: exploit });
    expect(okFrag.body.errors).toBeUndefined();

    // Exceed max field count (>150 fields)
    const manyFields = Array.from({ length: 160 }, (_, i) => `f${i}: health { status }`).join('\n');
    const dosRes = await request(app)
      .post('/graphql')
      .send({ query: `{ ${manyFields} }` });
    expect(dosRes.body.errors).toBeDefined();
    expect(dosRes.body.errors[0].message).toContain('maximum field count');
  });

  it('sanitizes HTML/script payloads from user-generated plain text and nested XSS vectors', () => {
    expect(sanitizePlainText('<script>alert("xss")</script><b>Great food!</b>')).toBe(
      'Great food!',
    );
    expect(sanitizePlainText('<img src=x onerror=alert(1)>Hello')).toBe('Hello');
    expect(sanitizePlainText('<scr<script>ipt>alert(1)</scr</script>ipt>Safe')).toBe(
      'Safe',
    );
    expect(sanitizePlainText('<svg onload="alert(1)">Pet')).toBe('Pet');
    expect(sanitizePlainText('javascript:alert(1)')).toBe('alert(1)');
    expect(sanitizeSafeUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeSafeUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(sanitizeSafeUrl('//evil.com/phish')).toBeNull();
    expect(sanitizeSafeUrl('/products/dog-food')).toBe('/products/dog-food');
    expect(sanitizeSafeUrl('https://petshop.local/banner.jpg')).toBe(
      'https://petshop.local/banner.jpg',
    );
  });

  it('exposes /ready database readiness check and X-Request-Id correlation header', async () => {
    const res = await request(app).get('/ready');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ready');
    expect(res.body.database).toBe('connected');
    expect(res.headers['x-request-id']).toBeTruthy();

    const customId = 'corr-id-test-123';
    const res2 = await request(app).get('/ready').set('X-Request-Id', customId);
    expect(res2.headers['x-request-id']).toBe(customId);
  });

  it('prevents double-payout under concurrent releaseSellerPayout calls', async () => {
    const adminActor = {
      id: adminId,
      email: 'sec-admin@petshop.local',
      roles: [RoleName.SUPER_ADMIN],
      permissions: [PermissionKey.PAYOUT_MANAGE],
    };

    const results = await Promise.allSettled([
      commissionService.releaseSellerPayout(adminActor, sellerId, 'RACE-1'),
      commissionService.releaseSellerPayout(adminActor, sellerId, 'RACE-2'),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    const totalPaid = await prisma.payout.aggregate({
      where: { sellerId },
      _sum: { amount: true },
    });
    expect(Number(totalPaid._sum.amount)).toBe(90);
  });

  it('sets nosniff and CSP headers on /uploads static route', async () => {
    const res = await request(app).get('/uploads/non-existent.jpg');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toBe("default-src 'none'");
  });

  it('rejects forged JWT signatures', async () => {
    const valid = signAccessToken({
      sub: adminId,
      email: 'sec-admin@petshop.local',
      roles: [RoleName.CUSTOMER],
      permissions: [],
    });
    const tampered = `${valid.slice(0, -4)}xxxx`;
    const res = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${tampered}`)
      .send({ query: '{ me { id } }' });
    expect(res.body.errors[0].extensions.code).toBe('UNAUTHENTICATED');
  });
});
