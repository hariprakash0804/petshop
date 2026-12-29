import crypto from 'crypto';
import path from 'path';
import express, { Express, Request, Response, NextFunction, RequestHandler } from 'express';
import { ApolloServer } from '@apollo/server';
import { expressMiddleware, ExpressContextFunctionArgument } from '@apollo/server/express4';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { env } from './config/env';
import { typeDefs, resolvers } from './graphql/schema';
import { prisma } from './database/prisma';
import { logger } from './utils/logger';
import { metricsService } from './modules/monitoring/metrics.service';
import { captureExceptionSafe, initSentry } from './modules/monitoring/sentry';
import { AuthUser } from './common/rbac';
import { extractAuthUser } from './middleware/auth.middleware';
import { AppLoaders, createLoaders } from './common/dataloaders';
import { createQueryComplexityRule } from './graphql/complexity';
import { uploadRouter } from './modules/storage/upload.routes';
import { adminReportRouter } from './modules/admin/report.routes';
import { invoiceRouter } from './modules/invoices/invoice.routes';
import { notificationRouter } from './modules/notifications/notification.routes';
import { resendWebhookRouter } from './modules/notifications/resend-webhook.routes';
import { razorpayWebhookRouter } from './modules/payments/webhook.routes';
import type { RequestMeta } from './modules/auth/auth.service';

export interface GraphQLContext {
  req: ExpressContextFunctionArgument['req'];
  res: ExpressContextFunctionArgument['res'];
  user: AuthUser | null;
  guestSessionId: string | null;
  requestMeta: RequestMeta;
  requestId: string;
  loaders: AppLoaders;
}

const REQUEST_ID_REGEX = /^[A-Za-z0-9_-]{1,128}$/;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function extractGuestSessionId(req: Request): string | null {
  const headerVal = req.headers['x-guest-cart-id'];
  if (typeof headerVal === 'string' && UUID_REGEX.test(headerVal)) {
    return headerVal;
  }
  return null;
}

export async function createApp(): Promise<{
  app: Express;
  apolloServer: ApolloServer<GraphQLContext>;
}> {
  const app = express();
  const isDeployed = env.NODE_ENV === 'production' || env.NODE_ENV === 'staging';
  initSentry();

  app.set('trust proxy', env.TRUST_PROXY);

  app.use(
    helmet({
      contentSecurityPolicy: isDeployed ? undefined : false,
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) {
          callback(null, true);
          return;
        }
        if (env.ALLOWED_ORIGINS.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error('Origin not allowed by CORS'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id', 'X-Guest-Cart-Id'],
    }),
  );

  app.use(cookieParser());
  // Preserve raw body for Razorpay & Resend webhook signature verification before express.json()
  app.use('/api/webhooks', express.raw({ type: 'application/json', limit: '1mb' }), razorpayWebhookRouter, resendWebhookRouter);
  app.use(express.json({ limit: '2mb' }));

  app.use((req: Request, res: Response, next: NextFunction) => {
    const incoming = req.headers['x-request-id'];
    const requestId =
      typeof incoming === 'string' && REQUEST_ID_REGEX.test(incoming)
        ? incoming
        : crypto.randomUUID();
    (req as Request & { requestId?: string }).requestId = requestId;
    res.setHeader('X-Request-Id', requestId);

    const start = Date.now();
    res.on('finish', () => {
      const durationMs = Date.now() - start;
      metricsService.recordHttpRequest(res.statusCode, durationMs);
      if (res.statusCode === 429) {
        metricsService.incrementCounter('security.rate_limit_hits');
      }
      if (req.path === '/health') return;
      logger.info(
        {
          requestId,
          method: req.method,
          path: req.path,
          statusCode: res.statusCode,
          durationMs,
        },
        'HTTP request completed',
      );
    });
    next();
  });

  app.use(
    rateLimit({
      windowMs: env.RATE_LIMIT_WINDOW_MS,
      max: env.RATE_LIMIT_MAX_REQUESTS,
      standardHeaders: true,
      legacyHeaders: false,
    }),
  );

  app.use(
    '/uploads',
    (_req: Request, res: Response, next: NextFunction) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'");
      next();
    },
    express.static(path.resolve(process.cwd(), 'uploads')),
  );
  app.use('/api/uploads', uploadRouter);
  app.use('/api/admin/reports', adminReportRouter);
  app.use('/api/invoices', invoiceRouter);
  app.use('/api/notifications', notificationRouter);

  app.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({
      status: 'ok',
      service: 'petshop-api',
      version: env.APP_VERSION,
      environment: env.NODE_ENV,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/ready', async (_req: Request, res: Response) => {
    const start = performance.now();
    try {
      await prisma.$queryRaw`SELECT 1`;
      const durationMs = Number((performance.now() - start).toFixed(2));
      metricsService.recordDbLatency(durationMs);
      res.status(200).json({
        status: 'ready',
        service: 'petshop-api',
        version: env.APP_VERSION,
        environment: env.NODE_ENV,
        database: 'connected',
        durationMs,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      const durationMs = Number((performance.now() - start).toFixed(2));
      logger.error({ err, durationMs }, 'Readiness check failed');
      captureExceptionSafe(err, { tags: { component: 'readiness' } });
      res.status(503).json({
        status: 'not_ready',
        service: 'petshop-api',
        version: env.APP_VERSION,
        environment: env.NODE_ENV,
        database: 'disconnected',
        durationMs,
        timestamp: new Date().toISOString(),
      });
    }
  });

  const apolloServer = new ApolloServer<GraphQLContext>({
    typeDefs,
    resolvers,
    introspection: !isDeployed,
    validationRules: [createQueryComplexityRule()],
    formatError: (formattedError, error) => {
      logger.error({ err: error }, 'GraphQL execution error');
      if (isDeployed) {
        return {
          message: formattedError.message,
          extensions: {
            code: formattedError.extensions?.code ?? 'INTERNAL_SERVER_ERROR',
          },
        };
      }
      return formattedError;
    },
  });

  await apolloServer.start();

  app.use(
    '/graphql',
    expressMiddleware(apolloServer, {
      context: async ({ req, res }) => {
        const expressReq = req as unknown as Request & { requestId?: string };
        const user = extractAuthUser(expressReq);
        const guestSessionId = extractGuestSessionId(expressReq);
        const requestMeta: RequestMeta = {
          ipAddress: expressReq.ip,
          userAgent: expressReq.headers['user-agent'],
        };
        const requestId = expressReq.requestId ?? crypto.randomUUID();
        return { req, res, user, guestSessionId, requestMeta, requestId, loaders: createLoaders() };
      },
    }) as unknown as RequestHandler,
  );

  app.use((err: Error, req: Request, res: Response, _next: NextFunction) => {
    const reqId = (req as Request & { requestId?: string }).requestId;
    logger.error({ err, requestId: reqId }, 'Unhandled Express error');
    captureExceptionSafe(err, { requestId: reqId, tags: { layer: 'express' } });
    res.status(500).json({
      error: 'Internal Server Error',
      ...(reqId ? { requestId: reqId } : {}),
    });
  });

  return { app, apolloServer };
}
