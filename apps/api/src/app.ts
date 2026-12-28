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
import { logger } from './utils/logger';
import { AuthUser } from './common/rbac';
import { extractAuthUser } from './middleware/auth.middleware';
import { AppLoaders, createLoaders } from './common/dataloaders';
import { uploadRouter } from './modules/storage/upload.routes';
import { adminReportRouter } from './modules/admin/report.routes';
import { notificationRouter } from './modules/notifications/notification.routes';
import type { RequestMeta } from './modules/auth/auth.service';

export interface GraphQLContext {
  req: ExpressContextFunctionArgument['req'];
  res: ExpressContextFunctionArgument['res'];
  user: AuthUser | null;
  guestSessionId: string | null;
  requestMeta: RequestMeta;
  loaders: AppLoaders;
}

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

  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: env.NODE_ENV === 'production' ? undefined : false,
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  app.use(
    cors({
      origin: env.CLIENT_URL,
      credentials: true,
    }),
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '2mb' }));

  app.use(
    rateLimit({
      windowMs: env.RATE_LIMIT_WINDOW_MS,
      max: env.RATE_LIMIT_MAX_REQUESTS,
      standardHeaders: true,
      legacyHeaders: false,
    }),
  );

  app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads')));
  app.use('/api/uploads', uploadRouter);
  app.use('/api/admin/reports', adminReportRouter);
  app.use('/api/notifications', notificationRouter);

  app.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({
      status: 'ok',
      service: 'petshop-api',
      environment: env.NODE_ENV,
      timestamp: new Date().toISOString(),
    });
  });

  const apolloServer = new ApolloServer<GraphQLContext>({
    typeDefs,
    resolvers,
    introspection: env.NODE_ENV !== 'production',
    formatError: (formattedError, error) => {
      logger.error({ err: error }, 'GraphQL execution error');
      if (env.NODE_ENV === 'production') {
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
        const expressReq = req as unknown as Request;
        const user = extractAuthUser(expressReq);
        const guestSessionId = extractGuestSessionId(expressReq);
        const requestMeta: RequestMeta = {
          ipAddress: expressReq.ip,
          userAgent: expressReq.headers['user-agent'],
        };
        return { req, res, user, guestSessionId, requestMeta, loaders: createLoaders() };
      },
    }) as unknown as RequestHandler,
  );

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    logger.error({ err }, 'Unhandled Express error');
    res.status(500).json({
      error: 'Internal Server Error',
    });
  });

  return { app, apolloServer };
}
