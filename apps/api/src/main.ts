import { createApp } from './app';
import { env } from './config/env';
import { prisma } from './database/prisma';
import { logger } from './utils/logger';
import {
  startEmailRecoveryWorker,
  stopEmailRecoveryWorker,
} from './modules/notifications/email-recovery.worker';

async function bootstrap(): Promise<void> {
  const { app, apolloServer } = await createApp();

  const server = app.listen(env.PORT, () => {
    logger.info(`PetShop 2.0 API running at http://localhost:${env.PORT}`);
    logger.info(`GraphQL endpoint ready at http://localhost:${env.PORT}/graphql`);
    startEmailRecoveryWorker();
  });

  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Shutting down gracefully...');
    stopEmailRecoveryWorker();
    await apolloServer.stop();
    await prisma.$disconnect();
    server.close(() => {
      logger.info('HTTP server closed');
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  logger.error({ err }, 'Failed to start server');
  process.exit(1);
});
