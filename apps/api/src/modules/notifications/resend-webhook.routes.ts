import crypto from 'crypto';
import { Router, Request, Response } from 'express';
import { env } from '../../config/env';
import { logger } from '../../utils/logger';
import { notificationService } from './notification.service';

export const resendWebhookRouter = Router();

export function verifyResendSvixSignature(params: {
  rawBody: Buffer;
  svixId: string;
  svixTimestamp: string;
  svixSignature: string;
  secret: string;
  nowSec?: number;
}): boolean {
  if (!params.secret || !params.svixId || !params.svixTimestamp || !params.svixSignature) {
    return false;
  }

  const ts = Number(params.svixTimestamp);
  const now = params.nowSec ?? Math.floor(Date.now() / 1000);
  if (!Number.isFinite(ts) || Math.abs(now - ts) > 300) {
    return false;
  }

  const cleanSecret = params.secret.startsWith('whsec_')
    ? params.secret.slice('whsec_'.length)
    : params.secret;
  const secretBytes = Buffer.from(cleanSecret, 'base64');
  const signedContent = `${params.svixId}.${params.svixTimestamp}.${params.rawBody.toString('utf8')}`;
  const expectedSig = crypto
    .createHmac('sha256', secretBytes)
    .update(signedContent)
    .digest('base64');

  const candidates = params.svixSignature
    .split(' ')
    .map((part) => part.trim())
    .filter((part) => part.startsWith('v1,'))
    .map((part) => part.slice(3));

  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  return candidates.some((cand) => {
    const candBuf = Buffer.from(cand, 'utf8');
    return candBuf.length === expectedBuf.length && crypto.timingSafeEqual(expectedBuf, candBuf);
  });
}

resendWebhookRouter.post('/resend', async (req: Request, res: Response) => {
  try {
    const svixId = req.headers['svix-id'];
    const svixTimestamp = req.headers['svix-timestamp'];
    const svixSignature = req.headers['svix-signature'];

    if (
      typeof svixId !== 'string' ||
      typeof svixTimestamp !== 'string' ||
      typeof svixSignature !== 'string'
    ) {
      res.status(401).json({ error: 'Missing webhook signature headers' });
      return;
    }

    const rawBody = Buffer.isBuffer(req.body)
      ? req.body
      : Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {}));

    const verified = verifyResendSvixSignature({
      rawBody,
      svixId,
      svixTimestamp,
      svixSignature,
      secret: env.RESEND_WEBHOOK_SECRET ?? '',
    });

    if (!verified) {
      res.status(401).json({ error: 'Invalid webhook signature' });
      return;
    }

    let parsed: { type?: string; data?: Record<string, unknown> } & Record<string, unknown>;
    try {
      parsed = JSON.parse(rawBody.toString('utf8'));
    } catch {
      res.status(400).json({ error: 'Malformed webhook JSON payload' });
      return;
    }

    if (typeof parsed.type !== 'string' || !parsed.type) {
      res.status(400).json({ error: 'Missing webhook event type' });
      return;
    }

    const result = await notificationService.handleResendWebhookEvent({
      eventId: svixId,
      eventType: parsed.type,
      payload: parsed,
    });

    res.status(200).json({ received: true, ...result });
  } catch (err) {
    logger.error({ err }, 'Resend webhook processing failed');
    res.status(500).json({ error: 'Webhook processing failed' });
  }
});
