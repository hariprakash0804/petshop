import { OrderStatus, Prisma } from '@prisma/client';
import { PermissionKey } from '@petshop/shared';
import { prisma } from '../../database/prisma';
import { AppError } from '../../common/errors';
import { AuthUser, requirePermission } from '../../common/rbac';

export class AdminCustomerService {
  async listCustomers(
    actor: AuthUser,
    args: { search?: string; status?: 'ACTIVE' | 'SUSPENDED'; page?: number; pageSize?: number },
  ) {
    requirePermission(actor, PermissionKey.USER_MANAGE);

    const page = Math.max(1, args.page ?? 1);
    const pageSize = Math.min(50, Math.max(1, args.pageSize ?? 15));

    const where: Prisma.UserWhereInput = {
      deletedAt: null,
      ...(args.status === 'ACTIVE'
        ? { isActive: true, isSuspended: false }
        : args.status === 'SUSPENDED'
          ? { isSuspended: true }
          : {}),
      ...(args.search && args.search.trim()
        ? {
            OR: [
              { email: { contains: args.search.trim(), mode: 'insensitive' } },
              { firstName: { contains: args.search.trim(), mode: 'insensitive' } },
              { lastName: { contains: args.search.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          phone: true,
          isActive: true,
          isSuspended: true,
          lastLoginAt: true,
          createdAt: true,
          orders: {
            where: { status: { not: OrderStatus.CANCELLED } },
            select: { grandTotal: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.user.count({ where }),
    ]);

    return {
      items: users.map((u) => ({
        id: u.id,
        email: u.email,
        firstName: u.firstName,
        lastName: u.lastName,
        phone: u.phone,
        isActive: u.isActive,
        isSuspended: u.isSuspended,
        lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
        createdAt: u.createdAt.toISOString(),
        totalOrders: u.orders.length,
        totalSpending: Number(
          u.orders.reduce((sum, o) => sum + Number(o.grandTotal), 0).toFixed(2),
        ),
      })),
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  async getCustomerDetail(actor: AuthUser, customerId: string) {
    requirePermission(actor, PermissionKey.USER_MANAGE);

    const user = await prisma.user.findUnique({
      where: { id: customerId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        phone: true,
        isActive: true,
        isSuspended: true,
        createdAt: true,
        lastLoginAt: true,
        addresses: true,
        orders: {
          orderBy: { createdAt: 'desc' },
          take: 20,
          select: {
            id: true,
            orderNumber: true,
            status: true,
            grandTotal: true,
            createdAt: true,
          },
        },
      },
    });

    if (!user) {
      throw new AppError('Customer not found', 'NOT_FOUND');
    }

    return {
      ...user,
      createdAt: user.createdAt.toISOString(),
      lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
    };
  }

  async suspendCustomer(actor: AuthUser, customerId: string, reason: string) {
    requirePermission(actor, PermissionKey.USER_MANAGE);

    if (actor.id === customerId) {
      throw new AppError('Cannot suspend your own account', 'BAD_USER_INPUT');
    }

    const target = await prisma.user.findUnique({
      where: { id: customerId },
      include: { roles: { include: { role: true } } },
    });
    if (!target) {
      throw new AppError('Customer not found', 'NOT_FOUND');
    }

    const isSuperAdmin = target.roles.some((r) => r.role.name === 'SUPER_ADMIN');
    if (isSuperAdmin) {
      throw new AppError('Cannot suspend a Super Admin account', 'FORBIDDEN');
    }

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: customerId },
        data: { isSuspended: true },
      });

      await tx.refreshToken.updateMany({
        where: { userId: customerId, revokedAt: null },
        data: { revokedAt: new Date(), revokedReason: 'ADMIN_SUSPENDED' },
      });

      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: 'CUSTOMER_SUSPENDED',
          entityType: 'User',
          entityId: customerId,
          metadata: { reason },
        },
      });
    });

    return true;
  }

  async reactivateCustomer(actor: AuthUser, customerId: string) {
    requirePermission(actor, PermissionKey.USER_MANAGE);

    const target = await prisma.user.findUnique({ where: { id: customerId } });
    if (!target) {
      throw new AppError('Customer not found', 'NOT_FOUND');
    }

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: customerId },
        data: { isSuspended: false, isActive: true },
      });

      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: 'CUSTOMER_REACTIVATED',
          entityType: 'User',
          entityId: customerId,
        },
      });
    });

    return true;
  }
}

export const adminCustomerService = new AdminCustomerService();
