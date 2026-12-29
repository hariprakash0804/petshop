import { Router, Request, Response } from 'express';
import { createGatewayProvider } from './razorpay.provider';
import { paymentService } from './payment.service';
import { logger } from '../../utils/logger';

export const razorpayWebhookRouter = Router();

razorpayWebhookRouter.post('/razorpay', async (req: Request, res: Response) => {
  try {
    const signature = req.headers['x-razorpay-signature'];
    if (typeof signature !== 'string' || !signature) {
      res.status(401).json({ error: 'Missing webhook signature' });
      return;
    }

    const rawBody = Buffer.isBuffer(req.body)
      ? req.body
      : Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {}));

    const gateway = createGatewayProvider();
    if (!gateway.verifyWebhookSignature(rawBody, signature)) {
      res.status(401).json({ error: 'Invalid webhook signature' });
      return;
    }

    let parsed: { id?: string; event?: string } & Record<string, unknown>;
    try {
      parsed = JSON.parse(rawBody.toString('utf8'));
    } catch {
      res.status(400).json({ error: 'Malformed webhook JSON payload' });
      return;
    }

    const headerEventId = req.headers['x-razorpay-event-id'];
    const eventId =
      typeof headerEventId === 'string' && headerEventId
        ? headerEventId
        : typeof parsed.id === 'string' && parsed.id
          ? parsed.id
          : '';
    const eventType = typeof parsed.event === 'string' ? parsed.event : '';

    if (!eventId || !eventType) {
      res.status(400).json({ error: 'Missing webhook event id or type' });
      return;
    }

    const result = await paymentService.handleRazorpayWebhookEvent({
      eventId,
      eventType,
      payload: parsed,
    });

    res.status(200).json({ received: true, ...result });
  } catch (err) {
    logger.error({ err }, 'Razorpay webhook processing failed');
    res.status(500).json({ error: 'Webhook processing failed' });
  }
});
