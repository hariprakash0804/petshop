import { DiscountType, Prisma } from '@prisma/client';
import { PermissionKey, createCouponSchema, updateCouponSchema } from '@petshop/shared';
import { prisma } from '../../database/prisma';
import { AppError } from '../../common/errors';
import { AuthUser, requirePermission } from '../../common/rbac';

export interface ValidatedCouponResult {
  couponId: string;
  code: string;
  discountType: DiscountType;
  discountAmount: number;
}

export class CouponService {
  async listAvailableCoupons() {
    const now = new Date();
    const coupons = await prisma.coupon.findMany({
      where: {
        deletedAt: null,
        isActive: true,
        OR: [{ startsAt: null }, { startsAt: { lte: now } }],
        AND: [{ OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] }],
      },
      orderBy: { createdAt: 'desc' },
    });

    return coupons.filter((c) => c.usageLimit === null || c.usedCount < c.usageLimit);
  }

  async validateCouponForUser(
    rawCode: string,
    userId: string,
    netSubtotal: number,
  ): Promise<ValidatedCouponResult> {
    const code = rawCode.trim().toUpperCase();
    const coupon = await prisma.coupon.findFirst({
      where: { code, deletedAt: null },
    });

    if (!coupon || !coupon.isActive) {
      throw new AppError('Coupon code is invalid or inactive', 'BAD_USER_INPUT');
    }

    const now = new Date();
    if (coupon.startsAt && coupon.startsAt > now) {
      throw new AppError('Coupon is not active yet', 'BAD_USER_INPUT');
    }
    if (coupon.expiresAt && coupon.expiresAt <= now) {
      throw new AppError('Coupon has expired', 'BAD_USER_INPUT');
    }
    if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
      throw new AppError('Coupon usage limit has been reached', 'BAD_USER_INPUT');
    }

    if (coupon.minOrderValue !== null && netSubtotal < Number(coupon.minOrderValue)) {
      throw new AppError(
        `Minimum order amount of $${Number(coupon.minOrderValue).toFixed(2)} required for this coupon`,
        'BAD_USER_INPUT',
      );
    }

    if (coupon.perCustomerLimit !== null) {
      const userUsageCount = await prisma.couponUsage.count({
        where: { couponId: coupon.id, userId },
      });
      if (userUsageCount >= coupon.perCustomerLimit) {
        throw new AppError(
          'You have already reached the usage limit for this coupon',
          'BAD_USER_INPUT',
        );
      }
    }

    const discountValue = Number(coupon.discountValue);
    let discountAmount = 0;

    if (coupon.discountType === DiscountType.PERCENTAGE) {
      discountAmount = Number(((netSubtotal * discountValue) / 100).toFixed(2));
      if (coupon.maxDiscount !== null) {
        discountAmount = Math.min(discountAmount, Number(coupon.maxDiscount));
      }
    } else {
      discountAmount = Math.min(discountValue, netSubtotal);
    }

    discountAmount = Number(Math.max(0, discountAmount).toFixed(2));

    return {
      couponId: coupon.id,
      code: coupon.code,
      discountType: coupon.discountType,
      discountAmount,
    };
  }

  async redeemCouponTx(
    tx: Prisma.TransactionClient,
    couponId: string,
    userId: string,
    orderId: string,
  ): Promise<void> {
    const affected = await tx.$executeRaw`
      UPDATE "Coupon"
      SET "usedCount" = "usedCount" + 1, "updatedAt" = NOW()
      WHERE "id" = ${couponId}::uuid
        AND "isActive" = true
        AND "deletedAt" IS NULL
        AND ("usageLimit" IS NULL OR "usedCount" < "usageLimit")
    `;

    if (affected === 0) {
      throw new AppError('Coupon is no longer available for redemption', 'CONFLICT');
    }

    await tx.couponUsage.create({
      data: {
        couponId,
        userId,
        orderId,
      },
    });
  }

  async createCoupon(actor: AuthUser, input: unknown) {
    requirePermission(actor, PermissionKey.COUPON_MANAGE);
    const parsed = createCouponSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('Invalid coupon input', 'BAD_USER_INPUT', {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const data = parsed.data;
    const existing = await prisma.coupon.findUnique({ where: { code: data.code } });
    if (existing) {
      throw new AppError('A coupon with this code already exists', 'CONFLICT');
    }

    if (data.discountType === 'PERCENTAGE' && data.discountValue > 100) {
      throw new AppError('Percentage discount cannot exceed 100%', 'BAD_USER_INPUT');
    }

    return prisma.coupon.create({
      data: {
        code: data.code,
        description: data.description ?? null,
        discountType: data.discountType as DiscountType,
        discountValue: data.discountValue,
        minOrderValue: data.minOrderValue ?? null,
        maxDiscount: data.maxDiscount ?? null,
        usageLimit: data.usageLimit ?? null,
        perCustomerLimit: data.perCustomerLimit ?? null,
        startsAt: data.startsAt ? new Date(data.startsAt) : null,
        expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
        isActive: data.isActive,
      },
    });
  }

  async updateCoupon(actor: AuthUser, id: string, input: unknown) {
    requirePermission(actor, PermissionKey.COUPON_MANAGE);
    const parsed = updateCouponSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('Invalid coupon update input', 'BAD_USER_INPUT', {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const existing = await prisma.coupon.findFirst({ where: { id, deletedAt: null } });
    if (!existing) {
      throw new AppError('Coupon not found', 'NOT_FOUND');
    }

    const data = parsed.data;
    return prisma.coupon.update({
      where: { id },
      data: {
        ...(data.code !== undefined ? { code: data.code } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(data.discountType !== undefined
          ? { discountType: data.discountType as DiscountType }
          : {}),
        ...(data.discountValue !== undefined ? { discountValue: data.discountValue } : {}),
        ...(data.minOrderValue !== undefined ? { minOrderValue: data.minOrderValue } : {}),
        ...(data.maxDiscount !== undefined ? { maxDiscount: data.maxDiscount } : {}),
        ...(data.usageLimit !== undefined ? { usageLimit: data.usageLimit } : {}),
        ...(data.perCustomerLimit !== undefined
          ? { perCustomerLimit: data.perCustomerLimit }
          : {}),
        ...(data.startsAt !== undefined
          ? { startsAt: data.startsAt ? new Date(data.startsAt) : null }
          : {}),
        ...(data.expiresAt !== undefined
          ? { expiresAt: data.expiresAt ? new Date(data.expiresAt) : null }
          : {}),
        ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
      },
    });
  }

  async deactivateCoupon(actor: AuthUser, id: string) {
    requirePermission(actor, PermissionKey.COUPON_MANAGE);
    const existing = await prisma.coupon.findFirst({ where: { id, deletedAt: null } });
    if (!existing) {
      throw new AppError('Coupon not found', 'NOT_FOUND');
    }
    return prisma.coupon.update({
      where: { id },
      data: { isActive: false },
    });
  }
}

export const couponService = new CouponService();
