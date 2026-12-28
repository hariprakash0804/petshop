import { RoleName } from '@prisma/client';
import { AuthService } from '../src/modules/auth/auth.service';
import { prisma } from '../src/database/prisma';
import { hashPassword, hashToken } from '../src/utils/crypto';

jest.mock('../src/database/prisma', () => {
  const mockTx = {
    user: { create: jest.fn(), update: jest.fn() },
    refreshToken: { create: jest.fn(), updateMany: jest.fn(), update: jest.fn() },
    passwordResetToken: { create: jest.fn(), update: jest.fn() },
    emailVerificationToken: { update: jest.fn() },
    auditLog: { create: jest.fn() },
  };
  return {
    prisma: {
      user: { findUnique: jest.fn(), update: jest.fn() },
      role: { findUnique: jest.fn() },
      refreshToken: { findUnique: jest.fn(), update: jest.fn(), updateMany: jest.fn() },
      passwordResetToken: { findUnique: jest.fn() },
      emailVerificationToken: { findUnique: jest.fn() },
      auditLog: { create: jest.fn() },
      $transaction: jest.fn((cb: (tx: typeof mockTx) => unknown) => cb(mockTx)),
      __mockTx: mockTx,
    },
  };
});

const mockedPrisma = prisma as unknown as {
  user: { findUnique: jest.Mock };
  role: { findUnique: jest.Mock };
  refreshToken: { findUnique: jest.Mock; update: jest.Mock; updateMany: jest.Mock };
  passwordResetToken: { findUnique: jest.Mock };
  emailVerificationToken: { findUnique: jest.Mock };
  auditLog: { create: jest.Mock };
  $transaction: jest.Mock;
  __mockTx: {
    user: { create: jest.Mock; update: jest.Mock };
    refreshToken: { create: jest.Mock; updateMany: jest.Mock; update: jest.Mock };
    passwordResetToken: { create: jest.Mock; update: jest.Mock };
    emailVerificationToken: { update: jest.Mock };
    auditLog: { create: jest.Mock };
  };
};

describe('AuthService Unit Tests', () => {
  const service = new AuthService();

  const buildDbUser = (overrides: Record<string, unknown> = {}) => ({
    id: 'user-1',
    email: 'jane@example.com',
    passwordHash: '',
    firstName: 'Jane',
    lastName: 'Doe',
    isActive: true,
    isSuspended: false,
    emailVerifiedAt: null,
    deletedAt: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    roles: [
      {
        role: {
          name: RoleName.CUSTOMER,
          permissions: [],
        },
      },
    ],
    ...overrides,
  });

  it('registers a new customer and rejects duplicate emails', async () => {
    mockedPrisma.user.findUnique.mockResolvedValueOnce(null);
    mockedPrisma.role.findUnique.mockResolvedValueOnce({ id: 'role-cust', name: RoleName.CUSTOMER });
    mockedPrisma.__mockTx.user.create.mockResolvedValueOnce({ id: 'user-1' });
    mockedPrisma.user.findUnique.mockResolvedValueOnce(buildDbUser());

    const res = await service.register({
      firstName: 'Jane',
      lastName: 'Doe',
      email: 'jane@example.com',
      password: 'Password123',
    });

    expect(res.accessToken).toBeTruthy();
    expect(res.refreshToken).toBeTruthy();
    expect(res.user.roles).toEqual(['CUSTOMER']);

    mockedPrisma.user.findUnique.mockResolvedValueOnce(buildDbUser());
    await expect(
      service.register({
        firstName: 'Jane',
        lastName: 'Doe',
        email: 'jane@example.com',
        password: 'Password123',
      }),
    ).rejects.toThrow('An account with this email already exists');
  });

  it('logs in valid user, rejects wrong password, and blocks suspended accounts', async () => {
    const passwordHash = await hashPassword('Password123');
    mockedPrisma.user.findUnique.mockResolvedValueOnce(buildDbUser({ passwordHash }));

    const res = await service.login({ email: 'jane@example.com', password: 'Password123' });
    expect(res.accessToken).toBeTruthy();

    mockedPrisma.user.findUnique.mockResolvedValueOnce(buildDbUser({ passwordHash }));
    await expect(
      service.login({ email: 'jane@example.com', password: 'WrongPassword1' }),
    ).rejects.toThrow('Invalid email or password');

    mockedPrisma.user.findUnique.mockResolvedValueOnce(
      buildDbUser({ passwordHash, isSuspended: true }),
    );
    await expect(
      service.login({ email: 'jane@example.com', password: 'Password123' }),
    ).rejects.toThrow('Account is suspended or inactive');
  });

  it('rotates refresh token atomically and revokes family on reuse detection', async () => {
    const rawToken = 'valid-refresh-token';
    mockedPrisma.refreshToken.findUnique.mockResolvedValueOnce({
      id: 'rt-1',
      userId: 'user-1',
      familyId: 'fam-1',
      tokenHash: hashToken(rawToken),
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
    });
    mockedPrisma.user.findUnique.mockResolvedValueOnce(buildDbUser());
    mockedPrisma.__mockTx.refreshToken.updateMany.mockResolvedValueOnce({ count: 1 });

    const rotated = await service.refreshToken(rawToken);
    expect(rotated.refreshToken).not.toBe(rawToken);
    expect(mockedPrisma.__mockTx.refreshToken.create).toHaveBeenCalled();

    // Reuse detection when revokedAt is already set
    mockedPrisma.refreshToken.findUnique.mockResolvedValueOnce({
      id: 'rt-1',
      userId: 'user-1',
      familyId: 'fam-1',
      tokenHash: hashToken(rawToken),
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: new Date(),
    });

    await expect(service.refreshToken(rawToken)).rejects.toThrow(
      'Refresh token reuse detected. Session revoked.',
    );
    expect(mockedPrisma.refreshToken.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { familyId: 'fam-1', revokedAt: null },
      }),
    );
  });

  it('handles concurrent refresh race safely without issuing duplicate tokens', async () => {
    const rawToken = 'race-token';
    mockedPrisma.refreshToken.findUnique.mockResolvedValueOnce({
      id: 'rt-race',
      userId: 'user-1',
      familyId: 'fam-race',
      tokenHash: hashToken(rawToken),
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
    });
    mockedPrisma.user.findUnique.mockResolvedValueOnce(buildDbUser());
    mockedPrisma.__mockTx.refreshToken.updateMany
      .mockResolvedValueOnce({ count: 0 })
      .mockResolvedValueOnce({ count: 1 });

    await expect(service.refreshToken(rawToken)).rejects.toThrow('Refresh token already rotated');
    expect(mockedPrisma.__mockTx.refreshToken.create).not.toHaveBeenCalled();
  });

  it('resets password, revokes all sessions, and rejects expired reset tokens', async () => {
    mockedPrisma.passwordResetToken.findUnique.mockResolvedValueOnce({
      id: 'prt-1',
      userId: 'user-1',
      expiresAt: new Date(Date.now() - 1000),
      usedAt: null,
    });

    await expect(
      service.resetPassword({ token: 'expired', newPassword: 'NewPassword123' }),
    ).rejects.toThrow('Password reset token is invalid or expired');

    mockedPrisma.passwordResetToken.findUnique.mockResolvedValueOnce({
      id: 'prt-2',
      userId: 'user-1',
      expiresAt: new Date(Date.now() + 60_000),
      usedAt: null,
    });

    const ok = await service.resetPassword({ token: 'valid', newPassword: 'NewPassword123' });
    expect(ok).toBe(true);
    expect(mockedPrisma.__mockTx.refreshToken.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 'user-1', revokedAt: null },
      }),
    );
  });
});
