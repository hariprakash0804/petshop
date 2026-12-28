import crypto from 'crypto';
import { RoleName } from '@prisma/client';
import {
  PermissionKey,
  RoleName as SharedRoleName,
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from '@petshop/shared';
import { prisma } from '../../database/prisma';
import { env } from '../../config/env';
import { AppError } from '../../common/errors';
import {
  DUMMY_PASSWORD_HASH,
  generateOpaqueToken,
  hashPassword,
  hashToken,
  signAccessToken,
  verifyPassword,
} from '../../utils/crypto';
import { logger } from '../../utils/logger';
import { emailProvider } from '../notifications/email.service';

export interface RequestMeta {
  ipAddress?: string;
  userAgent?: string;
}

export interface AuthUserDTO {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  isActive: boolean;
  emailVerified: boolean;
  roles: SharedRoleName[];
  permissions: PermissionKey[];
  createdAt: Date;
}

export interface AuthPayloadDTO {
  accessToken: string;
  refreshToken: string;
  user: AuthUserDTO;
}

function getRefreshExpiryDate(): Date {
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + env.JWT_REFRESH_EXPIRES_DAYS);
  return expiresAt;
}

async function loadUserWithRbac(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    include: {
      roles: {
        include: {
          role: {
            include: {
              permissions: {
                include: { permission: true },
              },
            },
          },
        },
      },
    },
  });
}

function mapUserToDTO(user: NonNullable<Awaited<ReturnType<typeof loadUserWithRbac>>>): AuthUserDTO {
  const roles = user.roles.map((ur) => ur.role.name as SharedRoleName);
  const permSet = new Set<PermissionKey>();
  for (const ur of user.roles) {
    for (const rp of ur.role.permissions) {
      permSet.add(rp.permission.key as PermissionKey);
    }
  }

  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    isActive: user.isActive,
    emailVerified: Boolean(user.emailVerifiedAt),
    roles,
    permissions: Array.from(permSet),
    createdAt: user.createdAt,
  };
}

export class AuthService {
  async register(input: unknown, meta: RequestMeta = {}): Promise<AuthPayloadDTO> {
    const parsed = registerSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('Validation failed', 'BAD_USER_INPUT', {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const { firstName, lastName, email, password } = parsed.data;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new AppError('An account with this email already exists', 'CONFLICT');
    }

    const customerRole = await prisma.role.findUnique({
      where: { name: RoleName.CUSTOMER },
    });
    if (!customerRole) {
      throw new AppError('Default CUSTOMER role is not configured', 'INTERNAL_SERVER_ERROR');
    }

    const passwordHash = await hashPassword(password);
    const rawRefreshToken = generateOpaqueToken();
    const refreshTokenHash = hashToken(rawRefreshToken);
    const familyId = crypto.randomUUID();

    const rawVerificationToken = generateOpaqueToken();
    const verificationHash = hashToken(rawVerificationToken);
    const verificationExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const createdUserId = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          passwordHash,
          firstName,
          lastName,
          roles: {
            create: { roleId: customerRole.id },
          },
          refreshTokens: {
            create: {
              familyId,
              tokenHash: refreshTokenHash,
              expiresAt: getRefreshExpiryDate(),
              ipAddress: meta.ipAddress,
              userAgent: meta.userAgent,
            },
          },
          emailVerificationTokens: {
            create: {
              tokenHash: verificationHash,
              expiresAt: verificationExpiresAt,
            },
          },
          auditLogs: {
            create: {
              action: 'USER_REGISTERED',
              entityType: 'User',
              ipAddress: meta.ipAddress,
              userAgent: meta.userAgent,
            },
          },
        },
      });

      return user.id;
    });

    await emailProvider.send({
      to: email,
      subject: 'Verify your PetShop 2.0 email',
      text: `Welcome to PetShop 2.0, ${firstName}! Please verify your email address.`,
    });

    const userWithRbac = await loadUserWithRbac(createdUserId);
    if (!userWithRbac) {
      throw new AppError('Failed to load created user', 'INTERNAL_SERVER_ERROR');
    }

    const userDTO = mapUserToDTO(userWithRbac);
    const accessToken = signAccessToken({
      sub: userDTO.id,
      email: userDTO.email,
      roles: userDTO.roles,
      permissions: userDTO.permissions,
    });

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      user: userDTO,
    };
  }

  async login(input: unknown, meta: RequestMeta = {}): Promise<AuthPayloadDTO> {
    const parsed = loginSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('Invalid login input', 'BAD_USER_INPUT', {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const { email, password } = parsed.data;
    const user = await prisma.user.findUnique({
      where: { email },
      include: {
        roles: {
          include: {
            role: {
              include: {
                permissions: { include: { permission: true } },
              },
            },
          },
        },
      },
    });

    // Constant-time password verification even when user does not exist
    const passwordMatches = await verifyPassword(
      password,
      user?.passwordHash ?? DUMMY_PASSWORD_HASH,
    );

    if (!user || user.deletedAt || !passwordMatches) {
      logger.warn({ email }, 'Failed login attempt');
      throw new AppError('Invalid email or password', 'UNAUTHENTICATED');
    }

    if (!user.isActive || user.isSuspended) {
      await prisma.auditLog.create({
        data: {
          actorId: user.id,
          action: 'LOGIN_BLOCKED_SUSPENDED',
          entityType: 'User',
          entityId: user.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
      });
      throw new AppError('Account is suspended or inactive', 'FORBIDDEN');
    }

    const rawRefreshToken = generateOpaqueToken();
    const refreshTokenHash = hashToken(rawRefreshToken);
    const familyId = crypto.randomUUID();

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
      });

      await tx.refreshToken.create({
        data: {
          userId: user.id,
          familyId,
          tokenHash: refreshTokenHash,
          expiresAt: getRefreshExpiryDate(),
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: 'USER_LOGIN',
          entityType: 'User',
          entityId: user.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
      });
    });

    const userDTO = mapUserToDTO(user);
    const accessToken = signAccessToken({
      sub: userDTO.id,
      email: userDTO.email,
      roles: userDTO.roles,
      permissions: userDTO.permissions,
    });

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      user: userDTO,
    };
  }

  async refreshToken(rawToken: string | undefined, meta: RequestMeta = {}): Promise<AuthPayloadDTO> {
    if (!rawToken) {
      throw new AppError('Refresh token is missing', 'UNAUTHENTICATED');
    }

    const tokenHash = hashToken(rawToken);
    const existing = await prisma.refreshToken.findUnique({
      where: { tokenHash },
    });

    if (!existing) {
      throw new AppError('Invalid refresh token', 'UNAUTHENTICATED');
    }

    // Reuse detection: if a previously revoked token is presented again, revoke the entire family
    if (existing.revokedAt) {
      await prisma.refreshToken.updateMany({
        where: { familyId: existing.familyId, revokedAt: null },
        data: { revokedAt: new Date(), revokedReason: 'TOKEN_REUSE_DETECTED' },
      });
      await prisma.auditLog.create({
        data: {
          actorId: existing.userId,
          action: 'REFRESH_TOKEN_REUSE_DETECTED',
          entityType: 'RefreshToken',
          entityId: existing.familyId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
      });
      throw new AppError('Refresh token reuse detected. Session revoked.', 'UNAUTHENTICATED');
    }

    if (existing.expiresAt <= new Date()) {
      await prisma.refreshToken.update({
        where: { id: existing.id },
        data: { revokedAt: new Date(), revokedReason: 'EXPIRED' },
      });
      throw new AppError('Refresh token expired', 'UNAUTHENTICATED');
    }

    const user = await loadUserWithRbac(existing.userId);
    if (!user || user.deletedAt || !user.isActive || user.isSuspended) {
      throw new AppError('User account is inactive or suspended', 'FORBIDDEN');
    }

    const newRawRefreshToken = generateOpaqueToken();
    const newRefreshTokenHash = hashToken(newRawRefreshToken);
    const newTokenId = crypto.randomUUID();

    // Atomic conditional update to prevent concurrent refresh race conditions
    await prisma.$transaction(async (tx) => {
      const updated = await tx.refreshToken.updateMany({
        where: {
          id: existing.id,
          revokedAt: null,
        },
        data: {
          revokedAt: new Date(),
          revokedReason: 'ROTATED',
          replacedByTokenId: newTokenId,
        },
      });

      if (updated.count === 0) {
        // Concurrent request already rotated this token; revoke family for safety
        await tx.refreshToken.updateMany({
          where: { familyId: existing.familyId, revokedAt: null },
          data: { revokedAt: new Date(), revokedReason: 'CONCURRENT_REUSE_DETECTED' },
        });
        throw new AppError('Refresh token already rotated', 'UNAUTHENTICATED');
      }

      await tx.refreshToken.create({
        data: {
          id: newTokenId,
          userId: user.id,
          familyId: existing.familyId,
          tokenHash: newRefreshTokenHash,
          expiresAt: getRefreshExpiryDate(),
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
      });
    });

    const userDTO = mapUserToDTO(user);
    const accessToken = signAccessToken({
      sub: userDTO.id,
      email: userDTO.email,
      roles: userDTO.roles,
      permissions: userDTO.permissions,
    });

    return {
      accessToken,
      refreshToken: newRawRefreshToken,
      user: userDTO,
    };
  }

  async logout(rawToken: string | undefined, meta: RequestMeta = {}): Promise<boolean> {
    if (!rawToken) {
      return true;
    }

    const tokenHash = hashToken(rawToken);
    const existing = await prisma.refreshToken.findUnique({ where: { tokenHash } });
    if (existing && !existing.revokedAt) {
      await prisma.refreshToken.update({
        where: { id: existing.id },
        data: { revokedAt: new Date(), revokedReason: 'USER_LOGOUT' },
      });
      await prisma.auditLog.create({
        data: {
          actorId: existing.userId,
          action: 'USER_LOGOUT',
          entityType: 'RefreshToken',
          entityId: existing.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
      });
    }

    return true;
  }

  async requestPasswordReset(input: unknown, meta: RequestMeta = {}): Promise<string> {
    const parsed = forgotPasswordSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('Invalid email address', 'BAD_USER_INPUT');
    }

    const { email } = parsed.data;
    const user = await prisma.user.findUnique({ where: { email } });

    if (user && !user.deletedAt && user.isActive) {
      const rawToken = generateOpaqueToken();
      const tokenHash = hashToken(rawToken);
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

      await prisma.$transaction(async (tx) => {
        await tx.passwordResetToken.create({
          data: {
            userId: user.id,
            tokenHash,
            expiresAt,
          },
        });
        await tx.auditLog.create({
          data: {
            actorId: user.id,
            action: 'PASSWORD_RESET_REQUESTED',
            entityType: 'User',
            entityId: user.id,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
          },
        });
      });

      await emailProvider.send({
        to: email,
        subject: 'PetShop 2.0 Password Reset',
        text: 'A password reset was requested for your account. Use the reset link within 1 hour.',
      });
    }

    return 'If an account with that email exists, a password reset link has been sent.';
  }

  async resetPassword(input: unknown, meta: RequestMeta = {}): Promise<boolean> {
    const parsed = resetPasswordSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('Invalid password reset input', 'BAD_USER_INPUT', {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const { token, newPassword } = parsed.data;
    const tokenHash = hashToken(token);

    const resetRecord = await prisma.passwordResetToken.findUnique({
      where: { tokenHash },
    });

    if (!resetRecord || resetRecord.usedAt || resetRecord.expiresAt <= new Date()) {
      throw new AppError('Password reset token is invalid or expired', 'BAD_USER_INPUT');
    }

    const passwordHash = await hashPassword(newPassword);

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: resetRecord.userId },
        data: { passwordHash },
      });

      await tx.passwordResetToken.update({
        where: { id: resetRecord.id },
        data: { usedAt: new Date() },
      });

      // Invalidate all active refresh sessions after password reset
      await tx.refreshToken.updateMany({
        where: { userId: resetRecord.userId, revokedAt: null },
        data: { revokedAt: new Date(), revokedReason: 'PASSWORD_RESET' },
      });

      await tx.auditLog.create({
        data: {
          actorId: resetRecord.userId,
          action: 'PASSWORD_RESET_COMPLETED',
          entityType: 'User',
          entityId: resetRecord.userId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
      });
    });

    return true;
  }

  async changePassword(userId: string, input: unknown, meta: RequestMeta = {}): Promise<boolean> {
    const parsed = changePasswordSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('Invalid password input', 'BAD_USER_INPUT', {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const { currentPassword, newPassword } = parsed.data;
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new AppError('User not found', 'NOT_FOUND');
    }

    const valid = await verifyPassword(currentPassword, user.passwordHash);
    if (!valid) {
      throw new AppError('Current password is incorrect', 'UNAUTHENTICATED');
    }

    const passwordHash = await hashPassword(newPassword);
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { passwordHash },
      });
      await tx.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date(), revokedReason: 'PASSWORD_CHANGED' },
      });
      await tx.auditLog.create({
        data: {
          actorId: userId,
          action: 'PASSWORD_CHANGED',
          entityType: 'User',
          entityId: userId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
      });
    });

    return true;
  }

  async verifyEmail(rawToken: string, meta: RequestMeta = {}): Promise<boolean> {
    if (!rawToken) {
      throw new AppError('Verification token is required', 'BAD_USER_INPUT');
    }

    const tokenHash = hashToken(rawToken);
    const record = await prisma.emailVerificationToken.findUnique({
      where: { tokenHash },
    });

    if (!record || record.usedAt || record.expiresAt <= new Date()) {
      throw new AppError('Email verification token is invalid or expired', 'BAD_USER_INPUT');
    }

    await prisma.$transaction(async (tx) => {
      await tx.emailVerificationToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      });
      await tx.user.update({
        where: { id: record.userId },
        data: { emailVerifiedAt: new Date() },
      });
      await tx.auditLog.create({
        data: {
          actorId: record.userId,
          action: 'EMAIL_VERIFIED',
          entityType: 'User',
          entityId: record.userId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
      });
    });

    return true;
  }

  async getMe(userId: string): Promise<AuthUserDTO> {
    const user = await loadUserWithRbac(userId);
    if (!user || user.deletedAt) {
      throw new AppError('User not found', 'NOT_FOUND');
    }
    return mapUserToDTO(user);
  }

  async getMySessions(userId: string) {
    return prisma.refreshToken.findMany({
      where: {
        userId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: {
        id: true,
        familyId: true,
        userAgent: true,
        ipAddress: true,
        createdAt: true,
        expiresAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }
}

export const authService = new AuthService();
