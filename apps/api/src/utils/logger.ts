import pino from 'pino';
import { env } from '../config/env';

export const logger = pino({
  level: env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'req.headers["x-csrf-token"]',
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
      'password',
      'passwordHash',
      'token',
      'accessToken',
      'refreshToken',
      'resetToken',
      'tokenHash',
    ],
    censor: '[REDACTED]',
  },
});
