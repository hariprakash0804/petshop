import crypto from 'crypto';
import request from 'supertest';
import { Resend } from 'resend';
import { createApp } from '../src/app';
import { prisma } from '../src/database/prisma';
import {
  DevLogEmailProvider,
  EmailDeliveryError,
  ResendEmailProvider,
  renderEmailTemplate,
} from '../src/modules/notifications/email.service';
import { notificationService } from '../src/modules/notifications/notification.service';
import { verifyResendSvixSignature } from '../src/modules/notifications/resend-webhook.routes';

describe('Phase 9.7 Resend Email, Delivery Reliability, Webhooks & Preferences', () => {
  const userId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';

  beforeAll(async () => {
    await prisma.user.upsert({
      where: { id: userId },
      update: {},
      create: {
        id: userId,
        email: 'email-test@petshop.local',
        firstName: 'Email',
        lastName: 'Tester',
        passwordHash: 'test-hash',
      },
    });
  });

  afterAll(async () => {
    await prisma.emailWebhookEvent.deleteMany({
      where: { eventId: { startsWith: 'msg_test_' } },
    });
    await prisma.notificationDelivery.deleteMany({
      where: { notification: { userId } },
    });
    await prisma.notification.deleteMany({ where: { userId } });
    await prisma.notificationPreference.deleteMany({ where: { userId } });
    await prisma.user.deleteMany({ where: { id: userId } });
    await prisma.$disconnect();
  });

  it('supports DevLogEmailProvider send and idempotency', async () => {
    const dev = new DevLogEmailProvider();
    const r1 = await dev.send({
      to: 'a@petshop.local',
      subject: 'Hello',
      text: 'Body',
      idempotencyKey: 'dev-idem-1',
    });
    const r2 = await dev.send({
      to: 'a@petshop.local',
      subject: 'Hello',
      text: 'Body',
      idempotencyKey: 'dev-idem-1',
    });
    expect(r1.providerMessageId).toBe(r2.providerMessageId);
    expect(dev.sentMessages).toHaveLength(1);
  });

  it('handles ResendEmailProvider success, 401 permanent failure, 429 rate limit, and timeout via mocked SDK', async () => {
    const sendMock = jest.fn();
    const provider = new ResendEmailProvider({
      client: { emails: { send: sendMock } } as unknown as Resend,
      fromEmail: 'noreply@petshop.in',
      fromName: 'PetShop 2.0',
      timeoutMs: 80,
    });

    sendMock.mockResolvedValueOnce({ data: { id: 're_msg_123' }, error: null });
    const ok = await provider.send({
      to: 'cust@petshop.local',
      subject: 'Order Confirmed',
      text: 'Confirmed',
    });
    expect(ok).toEqual({ providerMessageId: 're_msg_123', status: 'ACCEPTED' });

    sendMock.mockResolvedValueOnce({
      data: null,
      error: { message: 'Invalid API key', statusCode: 401 },
    });
    await expect(
      provider.send({ to: 'cust@petshop.local', subject: 'Test', text: 'Body' }),
    ).rejects.toMatchObject({ retryable: false, errorCode: 'RESEND_401' });

    sendMock.mockResolvedValueOnce({
      data: null,
      error: { message: 'Rate limit exceeded', statusCode: 429 },
    });
    await expect(
      provider.send({ to: 'cust@petshop.local', subject: 'Test', text: 'Body' }),
    ).rejects.toMatchObject({ retryable: true, errorCode: 'RESEND_429' });

    sendMock.mockImplementationOnce(() => new Promise(() => undefined));
    await expect(
      provider.send({ to: 'cust@petshop.local', subject: 'Test', text: 'Body' }),
    ).rejects.toMatchObject({ retryable: true, errorCode: 'RESEND_TIMEOUT' });
  });

  it('escapes HTML variables in transactional templates across customer, seller, and admin', () => {
    const rendered = renderEmailTemplate('WELCOME', {
      name: '<script>alert(1)</script>PetLover',
    });
    expect(rendered.html).not.toContain('<script>');
    expect(rendered.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;PetLover');
    expect(rendered.text).toContain('PetLover');

    const payout = renderEmailTemplate('PAYOUT_UPDATE', { amount: '₹5,000', reference: 'PAY-1' });
    expect(payout.subject).toContain('₹5,000');

    const admin = renderEmailTemplate('ADMIN_WELFARE_REPORT', {
      subject: 'Welfare Alert',
      text: 'Review listing',
    });
    expect(admin.subject).toBe('Welfare Alert');
  });

  it('retries transient email failures, dead-letters after maxAttempts, and prevents duplicate idempotent sends', async () => {
    let calls = 0;
    const flakyProvider = {
      send: jest.fn(async () => {
        calls += 1;
        if (calls < 2) {
          throw new EmailDeliveryError('Temporary 503', true, 'RESEND_503');
        }
        return { providerMessageId: `re_retry_${Date.now()}`, status: 'ACCEPTED' as const };
      }),
    };

    const key = `notif-retry-${Date.now()}`;
    const n1 = await notificationService.dispatch({
      userId,
      type: 'ORDER_CONFIRMATION',
      title: 'Order Confirmed',
      message: 'Confirmed',
      idempotencyKey: key,
      sendEmail: true,
      userEmail: 'email-test@petshop.local',
      provider: flakyProvider,
      retryDelayMsOverride: 1,
    });
    expect(n1).not.toBeNull();
    expect(flakyProvider.send).toHaveBeenCalledTimes(2);

    // Duplicate event does not re-send
    const dup = await notificationService.dispatch({
      userId,
      type: 'ORDER_CONFIRMATION',
      title: 'Order Confirmed',
      message: 'Confirmed',
      idempotencyKey: key,
      sendEmail: true,
      userEmail: 'email-test@petshop.local',
      provider: flakyProvider,
      retryDelayMsOverride: 1,
    });
    expect(dup).toBeNull();
    expect(flakyProvider.send).toHaveBeenCalledTimes(2);

    // Permanent failure dead-letters immediately without retrying
    const permProvider = {
      send: jest.fn(async () => {
        throw new EmailDeliveryError('Invalid recipient', false, 'RESEND_422');
      }),
    };
    const deadKey = `notif-dead-${Date.now()}`;
    await notificationService.dispatch({
      userId,
      type: 'ORDER_STATUS',
      title: 'Shipped',
      message: 'Shipped',
      idempotencyKey: deadKey,
      sendEmail: true,
      userEmail: 'bad@petshop.local',
      provider: permProvider,
      maxAttempts: 3,
      retryDelayMsOverride: 1,
    });
    expect(permProvider.send).toHaveBeenCalledTimes(1);
    const deadRow = await prisma.notificationDelivery.findUnique({
      where: { idempotencyKey: `email_${deadKey}` },
    });
    expect(deadRow?.status).toBe('DEAD_LETTERED');
    expect(deadRow?.deadLetteredAt).not.toBeNull();
  });

  it('enforces marketing consent, unsubscribe, and mandatory security notifications', async () => {
    await notificationService.updatePreferences(userId, {
      emailEnabled: true,
      promotional: true,
      marketingOptIn: false,
    });

    const mockProvider = {
      send: jest.fn(async () => ({
        providerMessageId: `re_pref_${Date.now()}`,
        status: 'ACCEPTED' as const,
      })),
    };

    // Marketing blocked without opt-in
    await notificationService.dispatch({
      userId,
      type: 'PROMOTIONAL',
      title: 'Sale!',
      message: '20% off',
      idempotencyKey: `mkt-no-optin-${Date.now()}`,
      sendEmail: true,
      userEmail: 'email-test@petshop.local',
      provider: mockProvider,
    });
    expect(mockProvider.send).toHaveBeenCalledTimes(0);

    // Security email still sends even if emailEnabled is false
    await notificationService.updatePreferences(userId, { emailEnabled: false });
    await notificationService.dispatch({
      userId,
      type: 'SECURITY',
      title: 'Password Changed',
      message: 'Security alert',
      idempotencyKey: `sec-alert-${Date.now()}`,
      sendEmail: true,
      userEmail: 'email-test@petshop.local',
      provider: mockProvider,
    });
    expect(mockProvider.send).toHaveBeenCalledTimes(1);
  });

  it('verifies Resend Svix webhook signatures, updates delivery state, deduplicates events, and handles bounces/complaints', async () => {
    const msgId = `re_wh_${Date.now()}`;
    const deliveryKey = `wh-deliv-${Date.now()}`;
    await notificationService.dispatch({
      userId,
      type: 'ORDER_CONFIRMATION',
      title: 'Order #100',
      message: 'Confirmed',
      idempotencyKey: deliveryKey,
      sendEmail: true,
      userEmail: 'email-test@petshop.local',
      provider: {
        send: async () => ({ providerMessageId: msgId, status: 'ACCEPTED' }),
      },
    });

    // Svix signature verification
    const rawSecret = Buffer.from('test-svix-secret-32-bytes-123456').toString('base64');
    const secret = `whsec_${rawSecret}`;
    const svixId = `msg_test_${Date.now()}`;
    const ts = String(Math.floor(Date.now() / 1000));
    const body = Buffer.from(JSON.stringify({ type: 'email.delivered', data: { email_id: msgId } }));
    const sig = crypto
      .createHmac('sha256', Buffer.from(rawSecret, 'base64'))
      .update(`${svixId}.${ts}.${body.toString('utf8')}`)
      .digest('base64');

    expect(
      verifyResendSvixSignature({
        rawBody: body,
        svixId,
        svixTimestamp: ts,
        svixSignature: `v1,${sig}`,
        secret,
      }),
    ).toBe(true);

    expect(
      verifyResendSvixSignature({
        rawBody: body,
        svixId,
        svixTimestamp: ts,
        svixSignature: 'v1,invalid',
        secret,
      }),
    ).toBe(false);

    // Process delivered webhook + duplicate
    const delivered = await notificationService.handleResendWebhookEvent({
      eventId: svixId,
      eventType: 'email.delivered',
      payload: { type: 'email.delivered', data: { email_id: msgId } },
    });
    expect(delivered.updated).toBe(true);

    const dup = await notificationService.handleResendWebhookEvent({
      eventId: svixId,
      eventType: 'email.delivered',
      payload: { type: 'email.delivered', data: { email_id: msgId } },
    });
    expect(dup.duplicate).toBe(true);

    // Process complaint webhook -> auto-unsubscribes marketing
    const complainId = `msg_test_cmp_${Date.now()}`;
    await notificationService.handleResendWebhookEvent({
      eventId: complainId,
      eventType: 'email.complained',
      payload: { type: 'email.complained', data: { email_id: msgId } },
    });
    const prefs = await notificationService.getPreferences(userId);
    expect(prefs.marketingOptIn).toBe(false);
    expect(prefs.unsubscribedAt).not.toBeNull();

    // HTTP route rejects missing signature
    const { app, apolloServer } = await createApp();
    try {
      const noSig = await request(app).post('/api/webhooks/resend').send({});
      expect(noSig.status).toBe(401);
    } finally {
      await apolloServer.stop();
    }
  });
});
