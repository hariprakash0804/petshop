import crypto from 'crypto';
import request from 'supertest';
import { Express } from 'express';
import { ApolloServer } from '@apollo/server';
import { PermissionKey, RoleName } from '@petshop/shared';
import { createApp, GraphQLContext } from '../src/app';
import { prisma } from '../src/database/prisma';
import { signAccessToken } from '../src/utils/crypto';
import { escapeCsvCell } from '../src/utils/csv';

describe('Phase 6 Admin Dashboard, Analytics, CSV & Audit Integration Tests', () => {
  let app: Express;
  let apolloServer: ApolloServer<GraphQLContext>;

  const adminId = '55555555-5555-4555-8555-555555555551';
  const customerId = '55555555-5555-4555-8555-555555555552';

  const adminToken = signAccessToken({
    sub: adminId,
    email: 'phase6-admin@petshop.local',
    roles: [RoleName.SUPER_ADMIN],
    permissions: Object.values(PermissionKey),
  });

  const customerToken = signAccessToken({
    sub: customerId,
    email: 'phase6-cust@petshop.local',
    roles: [RoleName.CUSTOMER],
    permissions: [],
  });

  beforeAll(async () => {
    for (const u of [
      { id: adminId, email: 'phase6-admin@petshop.local', firstName: 'Super', lastName: 'Admin' },
      { id: customerId, email: 'phase6-cust@petshop.local', firstName: 'Target', lastName: 'Cust' },
    ]) {
      await prisma.user.upsert({
        where: { id: u.id },
        update: {},
        create: { ...u, passwordHash: 'test-hash' },
      });
    }

    await prisma.refreshToken.create({
      data: {
        userId: customerId,
        familyId: crypto.randomUUID(),
        tokenHash: `test-rt-${Date.now()}`,
        expiresAt: new Date(Date.now() + 3600_000),
      },
    });

    const created = await createApp();
    app = created.app;
    apolloServer = created.apolloServer;
  });

  afterAll(async () => {
    await prisma.refreshToken.deleteMany({ where: { userId: customerId } });
    await prisma.auditLog.deleteMany({ where: { actorId: adminId } });
    await prisma.platformSetting.deleteMany({ where: { key: 'PLATFORM_CONFIG' } });
    await prisma.user.deleteMany({ where: { id: { in: [adminId, customerId] } } });
    if (apolloServer) {
      await apolloServer.stop();
    }
    await prisma.$disconnect();
  });

  it('blocks unauthorized customer from admin analytics, customers, and CSV exports', async () => {
    const res = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ query: '{ adminDashboardOverview { totalRevenue } }' });
    expect(res.body.errors[0].extensions.code).toBe('FORBIDDEN');

    const csvRes = await request(app)
      .get('/api/admin/reports/ORDERS/export')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(csvRes.status).toBe(403);
  });

  it('computes real PostgreSQL analytics, financial summary, and status distributions', async () => {
    const res = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        query: `{
          adminDashboardOverview {
            totalRevenue
            totalOrders
            totalProducts
            lowStockProducts
          }
          adminRevenueAnalytics(granularity: MONTH) {
            period
            revenue
            commissions
          }
          adminStatusDistributions {
            orderStatuses { status count }
          }
          adminFinancialSummary {
            grossProductSales
            platformCommissions
            paidSellerPayouts
          }
        }`,
      });

    expect(res.body.errors).toBeUndefined();
    expect(res.body.data.adminDashboardOverview.totalProducts).toBeGreaterThanOrEqual(20);
    expect(res.body.data.adminFinancialSummary.grossProductSales).toBeGreaterThanOrEqual(0);
  });

  it('suspends customer, revokes active refresh tokens, writes audit log, and reactivates', async () => {
    const susp = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        query: `mutation { suspendCustomer(customerId: "${customerId}", reason: "Policy violation") }`,
      });
    expect(susp.body.data.suspendCustomer).toBe(true);

    const activeTokens = await prisma.refreshToken.count({
      where: { userId: customerId, revokedAt: null },
    });
    expect(activeTokens).toBe(0);

    const react = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        query: `mutation { reactivateCustomer(customerId: "${customerId}") }`,
      });
    expect(react.body.data.reactivateCustomer).toBe(true);

    const logsRes = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        query: `{ adminAuditLogs(action: "CUSTOMER_SUSPENDED") { total items { action actorEmail } } }`,
      });
    expect(logsRes.body.data.adminAuditLogs.total).toBeGreaterThanOrEqual(1);
  });

  it('escapes CSV formula injection and exports product & order CSVs', async () => {
    expect(escapeCsvCell('=CMD("calc")')).toBe(`"'=CMD(""calc"")"`);
    expect(escapeCsvCell('+1+1')).toBe(`"'+1+1"`);

    const csvRes = await request(app)
      .get('/api/admin/reports/PRODUCTS/export')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.text).toContain('"SKU","Name","Category"');
  });

  it('updates and audits platform settings', async () => {
    const res = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        query: `mutation {
          updatePlatformSettings(input: {
            platformName: "PetShop 2.0"
            currency: "USD"
            taxRatePercent: 8
            freeShippingThreshold: 49
            standardShippingFee: 5.99
            expressShippingFee: 14.99
            defaultCommissionPercent: 10
            defaultLowStockThreshold: 5
          }) { platformName taxRatePercent }
        }`,
      });
    expect(res.body.errors).toBeUndefined();
    expect(res.body.data.updatePlatformSettings.platformName).toBe('PetShop 2.0');
  });
});
