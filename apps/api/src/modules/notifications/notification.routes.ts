import { Router, Request, Response } from 'express';
import { extractAuthUser } from '../../middleware/auth.middleware';
import { verifyAccessToken } from '../../utils/crypto';
import { notificationBus } from './notification.service';

export const notificationRouter = Router();

/**
 * Authenticated Server-Sent Events (SSE) stream for real-time notifications.
 * Strictly scopes events to the authenticated userId.
 */
notificationRouter.get('/stream', (req: Request, res: Response) => {
  let userId: string | null = extractAuthUser(req)?.id ?? null;

  if (!userId && typeof req.query.token === 'string') {
    try {
      const payload = verifyAccessToken(req.query.token);
      userId = payload.sub;
    } catch {
      userId = null;
    }
  }

  if (!userId) {
    res.status(401).json({ error: 'Authentication required for notification stream' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  res.write(`event: connected\ndata: ${JSON.stringify({ userId })}\n\n`);

  const onNotification = (payload: unknown) => {
    res.write(`event: notification\ndata: ${JSON.stringify(payload)}\n\n`);
  };

  const eventName = `notification:${userId}`;
  notificationBus.on(eventName, onNotification);

  const heartbeat = setInterval(() => {
    res.write(': heartbeat\n\n');
  }, 25_000);

  req.on('close', () => {
    clearInterval(heartbeat);
    notificationBus.off(eventName, onNotification);
    res.end();
  });
});
