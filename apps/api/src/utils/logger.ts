import pino from 'pino';
import { env } from '../config/env';

export const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-csrf-token"]',
  'req.headers["x-razorpay-signature"]',
  'req.headers["svix-signature"]',
  'req.body.variables.password',
  'req.body.variables.input.password',
  'req.body.variables.input.newPassword',
  'req.body.variables.input.currentPassword',
  '*.password',
  '*.passwordHash',
  '*.accessToken',
  '*.refreshToken',
  '*.resetToken',
  '*.tokenHash',
  '*.secret',
  '*.apiKey',
  '*.keySecret',
  '*.webhookSecret',
  '*.razorpaySignature',
  '*.signedUrl',
  '*.fileUrl',
  '*.documentUrl',
  'password',
  'passwordHash',
  'token',
  'accessToken',
  'refreshToken',
  'resetToken',
  'tokenHash',
  'apiKey',
  'keySecret',
  'webhookSecret',
  'razorpaySignature',
  'signedUrl',
];

export const logger = pino({
  level: env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL,
  base: {
    service: 'petshop-api',
    environment: env.NODE_ENV,
    version: env.APP_VERSION,
  },
  redact: {
    paths: REDACT_PATHS,
    censor: '[REDACTED]',
  },
});
