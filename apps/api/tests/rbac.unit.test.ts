import jwt from 'jsonwebtoken';
import { PermissionKey, RoleName } from '@petshop/shared';
import { assertCanManageRole, AuthUser, requireAuth, requirePermission, requireRole } from '../src/common/rbac';
import { hashPassword, hashToken, signAccessToken, verifyAccessToken, verifyPassword } from '../src/utils/crypto';
import { env } from '../src/config/env';

describe('Crypto & RBAC Unit Tests', () => {
  const customerUser: AuthUser = {
    id: 'u-cust',
    email: 'customer@example.com',
    roles: [RoleName.CUSTOMER],
    permissions: [],
  };

  const adminUser: AuthUser = {
    id: 'u-admin',
    email: 'admin@example.com',
    roles: [RoleName.ADMIN],
    permissions: [PermissionKey.PRODUCT_MANAGE, PermissionKey.ANALYTICS_READ, PermissionKey.ROLE_MANAGE],
  };

  const superAdminUser: AuthUser = {
    id: 'u-super',
    email: 'super@example.com',
    roles: [RoleName.SUPER_ADMIN],
    permissions: [],
  };

  it('hashes and verifies passwords securely', async () => {
    const hash = await hashPassword('StrongPass123');
    expect(hash).not.toBe('StrongPass123');
    expect(await verifyPassword('StrongPass123', hash)).toBe(true);
    expect(await verifyPassword('WrongPass123', hash)).toBe(false);
  });

  it('hashes opaque tokens deterministically with sha256', () => {
    const h1 = hashToken('raw-token-abc');
    const h2 = hashToken('raw-token-abc');
    expect(h1).toBe(h2);
    expect(h1).not.toBe('raw-token-abc');
    expect(h1).toHaveLength(64);
  });

  it('signs and verifies access tokens and rejects expired/invalid tokens', () => {
    const token = signAccessToken({
      sub: customerUser.id,
      email: customerUser.email,
      roles: customerUser.roles,
      permissions: customerUser.permissions,
    });
    const decoded = verifyAccessToken(token);
    expect(decoded.sub).toBe(customerUser.id);

    const expired = jwt.sign({ sub: 'u1' }, env.JWT_ACCESS_SECRET, {
      expiresIn: -10,
      issuer: 'petshop-api',
      audience: 'petshop-web',
    });
    expect(() => verifyAccessToken(expired)).toThrow();
    expect(() => verifyAccessToken('invalid.jwt.token')).toThrow();
  });

  it('enforces requireAuth, requireRole, and requirePermission', () => {
    expect(() => requireAuth(null)).toThrow('Authentication required');
    expect(() => requireRole(customerUser, [RoleName.ADMIN])).toThrow('Insufficient role privileges');
    expect(() => requirePermission(customerUser, PermissionKey.ANALYTICS_READ)).toThrow(
      'Missing required permission',
    );

    expect(requireRole(adminUser, [RoleName.ADMIN])).toEqual(adminUser);
    expect(requirePermission(adminUser, PermissionKey.ANALYTICS_READ)).toEqual(adminUser);
    expect(requirePermission(superAdminUser, PermissionKey.AUDIT_LOG_READ)).toEqual(superAdminUser);
  });

  it('prevents ADMIN from assigning SUPER_ADMIN role', () => {
    expect(() => assertCanManageRole(adminUser, RoleName.SUPER_ADMIN)).toThrow(
      'Only a Super Admin can assign or modify Super Admin privileges',
    );
    expect(() => assertCanManageRole(superAdminUser, RoleName.SUPER_ADMIN)).not.toThrow();
  });
});
