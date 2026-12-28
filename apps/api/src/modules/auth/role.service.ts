import { RoleName } from '@prisma/client';
import { RoleName as SharedRoleName } from '@petshop/shared';
import { prisma } from '../../database/prisma';
import { AppError } from '../../common/errors';
import { AuthUser, assertCanManageRole } from '../../common/rbac';

export class RoleService {
  async assignRole(actor: AuthUser, targetUserId: string, roleName: SharedRoleName): Promise<boolean> {
    assertCanManageRole(actor, roleName);

    const role = await prisma.role.findUnique({
      where: { name: roleName as RoleName },
    });
    if (!role) {
      throw new AppError('Role not found', 'NOT_FOUND');
    }

    const targetUser = await prisma.user.findUnique({
      where: { id: targetUserId },
      include: { roles: { include: { role: true } } },
    });
    if (!targetUser || targetUser.deletedAt) {
      throw new AppError('Target user not found', 'NOT_FOUND');
    }

    // Prevent non-SuperAdmin from modifying an existing SuperAdmin account
    const targetIsSuperAdmin = targetUser.roles.some(
      (ur) => ur.role.name === RoleName.SUPER_ADMIN,
    );
    if (targetIsSuperAdmin && !actor.roles.includes(SharedRoleName.SUPER_ADMIN)) {
      throw new AppError('Cannot modify a Super Admin account', 'FORBIDDEN');
    }

    await prisma.$transaction(async (tx) => {
      await tx.userRole.upsert({
        where: { userId_roleId: { userId: targetUserId, roleId: role.id } },
        update: {},
        create: { userId: targetUserId, roleId: role.id },
      });

      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: 'ROLE_ASSIGNED',
          entityType: 'UserRole',
          entityId: targetUserId,
          metadata: { roleName },
        },
      });
    });

    return true;
  }
}

export const roleService = new RoleService();
