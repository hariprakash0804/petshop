import { PrismaClient, RoleName } from '@prisma/client';
import { PermissionKey } from '@petshop/shared';

export const REQUIRED_ROLES: RoleName[] = [
  RoleName.CUSTOMER,
  RoleName.SELLER,
  RoleName.ADMIN,
  RoleName.SUPER_ADMIN,
];

export const PERMISSIONS: Array<{ key: PermissionKey; description: string }> = [
  { key: PermissionKey.USER_MANAGE, description: 'Manage customer accounts and status' },
  { key: PermissionKey.PRODUCT_MANAGE, description: 'Create, update, and archive products' },
  { key: PermissionKey.CATEGORY_MANAGE, description: 'Create, update, and toggle categories' },
  { key: PermissionKey.BRAND_MANAGE, description: 'Create, update, and toggle brands' },
  { key: PermissionKey.ORDER_MANAGE, description: 'View and update customer orders and returns' },
  { key: PermissionKey.INVENTORY_MANAGE, description: 'Adjust stock and view inventory logs' },
  { key: PermissionKey.COUPON_MANAGE, description: 'Create and manage promotional coupons' },
  { key: PermissionKey.REVIEW_MANAGE, description: 'Moderate product reviews' },
  { key: PermissionKey.ANALYTICS_READ, description: 'View sales and inventory analytics' },
  { key: PermissionKey.ROLE_MANAGE, description: 'Assign roles and manage admin accounts' },
  { key: PermissionKey.AUDIT_LOG_READ, description: 'View system security and audit logs' },
  { key: PermissionKey.SELLER_MANAGE, description: 'Verify, reject, and suspend marketplace sellers' },
  { key: PermissionKey.PET_LISTING_MODERATE, description: 'Approve, reject, and suspend live pet listings' },
  { key: PermissionKey.WELFARE_REPORT_REVIEW, description: 'Investigate and resolve animal welfare reports' },
  { key: PermissionKey.PAYOUT_MANAGE, description: 'Manage seller commissions and payout releases' },
];

export const ADMIN_PERMISSIONS: PermissionKey[] = [
  PermissionKey.USER_MANAGE,
  PermissionKey.PRODUCT_MANAGE,
  PermissionKey.CATEGORY_MANAGE,
  PermissionKey.BRAND_MANAGE,
  PermissionKey.ORDER_MANAGE,
  PermissionKey.INVENTORY_MANAGE,
  PermissionKey.COUPON_MANAGE,
  PermissionKey.REVIEW_MANAGE,
  PermissionKey.ANALYTICS_READ,
  PermissionKey.SELLER_MANAGE,
  PermissionKey.PET_LISTING_MODERATE,
  PermissionKey.WELFARE_REPORT_REVIEW,
  PermissionKey.PAYOUT_MANAGE,
];

/**
 * Idempotently upserts default RBAC roles, permissions, and role-permission mappings
 * without overwriting existing role descriptions or duplicating records.
 */
export async function seedRbac(prisma: PrismaClient): Promise<Map<RoleName, string>> {
  const roles = new Map<RoleName, string>();
  for (const name of REQUIRED_ROLES) {
    const role = await prisma.role.upsert({
      where: { name },
      update: {},
      create: {
        name,
        description: `${name} role`,
      },
    });
    roles.set(name, role.id);
  }

  const permissions = new Map<string, string>();
  for (const perm of PERMISSIONS) {
    const record = await prisma.permission.upsert({
      where: { key: perm.key },
      update: { description: perm.description },
      create: perm,
    });
    permissions.set(perm.key, record.id);
  }

  const adminRoleId = roles.get(RoleName.ADMIN);
  const superAdminRoleId = roles.get(RoleName.SUPER_ADMIN);
  if (!adminRoleId || !superAdminRoleId) {
    throw new Error('Required ADMIN or SUPER_ADMIN role missing after upsert');
  }

  for (const key of ADMIN_PERMISSIONS) {
    const permissionId = permissions.get(key);
    if (!permissionId) continue;
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: adminRoleId, permissionId } },
      update: {},
      create: { roleId: adminRoleId, permissionId },
    });
  }

  for (const perm of PERMISSIONS) {
    const permissionId = permissions.get(perm.key);
    if (!permissionId) continue;
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: superAdminRoleId, permissionId } },
      update: {},
      create: { roleId: superAdminRoleId, permissionId },
    });
  }

  return roles;
}

/**
 * Verifies all required RBAC roles exist in the target database.
 */
export async function verifyRequiredRoles(prisma: PrismaClient): Promise<RoleName[]> {
  const existing = await prisma.role.findMany({
    where: { name: { in: REQUIRED_ROLES } },
    select: { name: true },
  });
  const present = new Set(existing.map((r) => r.name));
  const missing = REQUIRED_ROLES.filter((role) => !present.has(role));
  if (missing.length > 0) {
    throw new Error(`Missing required RBAC roles: ${missing.join(', ')}`);
  }
  return existing.map((r) => r.name);
}
