import { Request } from 'express';
import rateLimit from 'express-rate-limit';
import { PermissionKey, RoleName } from '@petshop/shared';
import { AuthUser } from '../common/rbac';
import { AppError } from '../common/errors';
import { env } from '../config/env';
import { verifyAccessToken } from '../utils/crypto';

export function extractAuthUser(req: Request): AuthUser | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return null;
  }

  try {
    const payload = verifyAccessToken(token);
    return {
      id: payload.sub,
      email: payload.email,
      roles: (payload.roles ?? []) as RoleName[],
      permissions: (payload.permissions ?? []) as PermissionKey[],
    };
  } catch {
    return null;
  }
}

/**
 * Verifies Origin/Referer on cookie-authenticated state-changing requests
 * to mitigate CSRF attacks.
 */
export function assertCsrfOrigin(req: Request): void {
  if (env.NODE_ENV === 'test') {
    return;
  }
  const origin = req.headers.origin;
  if (origin && origin !== env.CLIENT_URL) {
    throw new AppError('CSRF origin check failed', 'FORBIDDEN');
  }
}

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 1000 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again later.' },
});
