import { env } from '../../config/env';
import { logger } from '../../utils/logger';

const reportedErrors = new WeakSet<object>();
let sentryInitialized = false;

export interface SafeErrorContext {
  requestId?: string;
  userId?: string;
  operationName?: string;
  tags?: Record<string, string>;
}

export function scrubSensitiveText(input: string): string {
  return input
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/(rzp_(?:test|live)_[A-Za-z0-9]+|re_[A-Za-z0-9_]+|whsec_[A-Za-z0-9+/=]+)/g, '[REDACTED]');
}

export function initSentry(): boolean {
  if (!env.SENTRY_DSN || env.SENTRY_DSN.trim().length === 0) {
    sentryInitialized = false;
    return false;
  }
  sentryInitialized = true;
  logger.info(
    {
      environment: env.NODE_ENV,
      release: env.APP_VERSION,
      sampleRate: env.SENTRY_TRACES_SAMPLE_RATE,
    },
    'Sentry error tracking initialized',
  );
  return true;
}

export function isSentryEnabled(): boolean {
  return sentryInitialized;
}

export function captureExceptionSafe(err: unknown, context: SafeErrorContext = {}): boolean {
  if (typeof err === 'object' && err !== null) {
    if (reportedErrors.has(err)) {
      return false;
    }
    reportedErrors.add(err);
  }

  const rawMsg = err instanceof Error ? err.message : String(err);
  const safeMsg = scrubSensitiveText(rawMsg);

  logger.error(
    {
      errorMessage: safeMsg,
      requestId: context.requestId,
      userId: context.userId,
      operationName: context.operationName,
      tags: context.tags,
      environment: env.NODE_ENV,
      release: env.APP_VERSION,
    },
    'Captured application exception',
  );

  return sentryInitialized;
}
