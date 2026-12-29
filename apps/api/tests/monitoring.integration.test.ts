import request from 'supertest';
import { PermissionKey, RoleName } from '@petshop/shared';
import { createApp } from '../src/app';
import { prisma } from '../src/database/prisma';
import { signAccessToken } from '../src/utils/crypto';
import { REDACT_PATHS } from '../src/utils/logger';
import { captureExceptionSafe, initSentry, scrubSensitiveText } from '../src/modules/monitoring/sentry';
import { metricsService } from '../src/modules/monitoring/metrics.service';
import { alertingService } from '../src/modules/monitoring/alerting.service';
import { runEmailRecoverySweep } from '../src/modules/notifications/email-recovery.worker';
import { EmailDeliveryError } from '../src/modules/notifications/email.service';

describe('Phase 9.9 Observability, Redaction, Alerting, Recovery Worker & Health', () => {
  const userId = 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1';
  const adminActor = {
    id: userId,
    email: 'ops-admin@petshop.local',
    roles: [RoleName.SUPER_ADMIN],
    permissions: [PermissionKey.AUDIT_LOG_READ, PermissionKey.ROLE_MANAGE],
  };

  beforeAll(async () => {
    await prisma.user.upsert({
      where: { id: userId },
      update: {},
      create: {
        id: userId,
        email: 'ops-admin@petshop.local',
        firstName: 'Ops',
        lastName: 'Admin',
        passwordHash: 'test-hash',
      },
    });
  });

  afterAll(async () => {
    await prisma.operationalAlert.deleteMany({ where: { dedupeKey: { startsWith: 'test-alert-' } } });
    await prisma.notificationDelivery.deleteMany({ where: { notification: { userId } } });
    await prisma.notification.deleteMany({ where: { userId } });
    await prisma.user.deleteMany({ where: { id: userId } });
    await prisma.$disconnect();
  });

  it('configures Pino sensitive-field redaction and scrubs secrets in Sentry wrapper', () => {
    expect(REDACT_PATHS).toContain('req.headers.authorization');
    expect(REDACT_PATHS).toContain('req.headers["x-razorpay-signature"]');
    expect(REDACT_PATHS).toContain('req.headers["svix-signature"]');
    expect(REDACT_PATHS).toContain('*.signedUrl');
    expect(REDACT_PATHS).toContain('*.razorpaySignature');

    expect(initSentry()).toBe(false); // No SENTRY_DSN in test env
    const err = new Error('Bearer eyJabc.def.ghi failed with key rzp_test_123456');
    expect(scrubSensitiveText(err.message)).not.toContain('eyJabc');
    expect(scrubSensitiveText(err.message)).not.toContain('rzp_test_123456');
    // Deduplicates repeated exception instances
    captureExceptionSafe(err, { requestId: 'req-1' });
    expect(captureExceptionSafe(err, { requestId: 'req-1' })).toBe(false);
  });

  it('returns /health and /ready with DB status and 503 when DB check fails', async () => {
    const { app, apolloServer } = await createApp();
    try {
      const h = await request(app).get('/health');
      expect(h.status).toBe(200);
      expect(h.body.status).toBe('ok');
      expect(h.body.version).toBeTruthy();

      const r = await request(app).get('/ready');
      expect(r.status).toBe(200);
      expect(r.body.database).toBe('connected');
      expect(typeof r.body.durationMs).toBe('number');

      const spy = jest.spyOn(prisma, '$queryRaw').mockRejectedValueOnce(new Error('DB down'));
      const down = await request(app).get('/ready');
      expect(down.status).toBe(503);
      expect(down.body.database).toBe('disconnected');
      spy.mockRestore();
    } finally {
      await apolloServer.stop();
    }
  });

  it('records bounded HTTP/DB metrics and enforces RBAC on adminOperationsOverview', async () => {
    metricsService.reset();
    metricsService.recordHttpRequest(200, 15);
    metricsService.recordHttpRequest(500, 45);
    metricsService.recordGraphqlOperation('heavyQuery', 300);

    const snap = metricsService.getSnapshot();
    expect(snap.totalRequests).toBe(2);
    expect(snap.errorRequests).toBe(1);
    expect(snap.errorRatePercent).toBe(50);
    expect(snap.slowGraphqlOps).toHaveLength(1);

    const { app, apolloServer } = await createApp();
    const custToken = signAccessToken({
      sub: userId,
      email: 'ops-admin@petshop.local',
      roles: [RoleName.CUSTOMER],
      permissions: [],
    });
    const opsToken = signAccessToken({
      sub: userId,
      email: 'ops-admin@petshop.local',
      roles: [RoleName.ADMIN],
      permissions: [PermissionKey.AUDIT_LOG_READ],
    });

    try {
      const denied = await request(app)
        .post('/graphql')
        .set('Authorization', `Bearer ${custToken}`)
        .send({ query: '{ adminOperationsOverview { apiStatus } }' });
      expect(denied.body.errors?.[0]?.extensions?.code).toBe('FORBIDDEN');

      const ok = await request(app)
        .post('/graphql')
        .set('Authorization', `Bearer ${opsToken}`)
        .send({ query: '{ adminOperationsOverview { apiStatus databaseStatus } }' });
      expect(ok.body.data.adminOperationsOverview.apiStatus).toBe('ok');
      expect(ok.body.data.adminOperationsOverview.databaseStatus).toBe('connected');
    } finally {
      await apolloServer.stop();
    }
  });

  it('deduplicates operational alerts within cooldown and supports acknowledge/resolve', async () => {
    const dedupeKey = `test-alert-${Date.now()}`;
    const a1 = await alertingService.raiseAlert({
      dedupeKey,
      category: 'PAYMENT',
      severity: 'HIGH',
      title: 'Webhook Failure',
      message: 'First occurrence',
      cooldownMinutes: 10,
    });
    const a2 = await alertingService.raiseAlert({
      dedupeKey,
      category: 'PAYMENT',
      severity: 'HIGH',
      title: 'Webhook Failure',
      message: 'Second occurrence',
      cooldownMinutes: 10,
    });
    expect(a1.id).toBe(a2.id);
    expect(a2.occurrences).toBe(2);

    const acked = await alertingService.acknowledgeAlert(adminActor, a1.id);
    expect(acked.status).toBe('ACKNOWLEDGED');

    const resolved = await alertingService.resolveAlert(adminActor, a1.id);
    expect(resolved.status).toBe('RESOLVED');
  });

  it('recovers overdue FAILED email deliveries safely across concurrent FOR UPDATE SKIP LOCKED workers', async () => {
    const notif = await prisma.notification.create({
      data: {
        userId,
        type: 'ORDER_STATUS',
        title: 'Recovery Test',
        message: 'Testing worker recovery',
        deliveries: {
          create: {
            channel: 'EMAIL',
            status: 'FAILED',
            attempts: 1,
            idempotencyKey: `recov-${Date.now()}`,
            nextRetryAt: new Date(Date.now() - 5000),
          },
        },
      },
      include: { deliveries: true },
    });

    const mockProvider = {
      send: jest.fn(async () => ({
        providerMessageId: `re_rec_${Date.now()}_${Math.random()}`,
        status: 'ACCEPTED' as const,
      })),
    };

    const [r1, r2] = await Promise.all([
      runEmailRecoverySweep(mockProvider, 3),
      runEmailRecoverySweep(mockProvider, 3),
    ]);

    expect(r1.claimed + r2.claimed).toBe(1);
    expect(r1.recovered + r2.recovered).toBe(1);
    expect(mockProvider.send).toHaveBeenCalledTimes(1);

    // Permanent failure dead-letters on sweep
    const notif2 = await prisma.notification.create({
      data: {
        userId,
        type: 'ORDER_STATUS',
        title: 'Permanent Fail Test',
        message: 'Testing dead-letter',
        deliveries: {
          create: {
            channel: 'EMAIL',
            status: 'FAILED',
            attempts: 1,
            idempotencyKey: `recov-perm-${Date.now()}`,
            nextRetryAt: new Date(Date.now() - 5000),
          },
        },
      },
      include: { deliveries: true },
    });

    const permProvider = {
      send: jest.fn(async () => {
        throw new EmailDeliveryError('Bad address', false, 'RESEND_422');
      }),
    };
    const permRes = await runEmailRecoverySweep(permProvider, 3);
    expect(permRes.deadLettered).toBe(1);
    const updated = await prisma.notificationDelivery.findUnique({
      where: { id: notif2.deliveries[0]!.id },
    });
    expect(updated?.status).toBe('DEAD_LETTERED');

    // Reclaims expired PROCESSING lease left behind by a crashed worker
    const crashedNotif = await prisma.notification.create({
      data: {
        userId,
        type: 'ORDER_STATUS',
        title: 'Expired Lease Test',
        message: 'Testing crashed worker lease recovery',
        deliveries: {
          create: {
            channel: 'EMAIL',
            status: 'PROCESSING',
            attempts: 1,
            idempotencyKey: `recov-lease-${Date.now()}`,
            claimToken: 'crashed-worker-token',
            claimExpiresAt: new Date(Date.now() - 10_000),
          },
        },
      },
      include: { deliveries: true },
    });

    const leaseRes = await runEmailRecoverySweep(mockProvider, 3);
    expect(leaseRes.recovered).toBe(1);
    const reclaimed = await prisma.notificationDelivery.findUnique({
      where: { id: crashedNotif.deliveries[0]!.id },
    });
    expect(reclaimed?.status).toBe('ACCEPTED');
    expect(reclaimed?.claimToken).toBeNull();

    await prisma.operationalAlert.deleteMany({ where: { dedupeKey: 'email-dead-letter-spike' } });
    expect(notif.id).toBeTruthy();
  });
});
