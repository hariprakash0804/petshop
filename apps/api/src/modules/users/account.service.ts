import {
  addressSchema,
  indianPinRegex,
  newsletterSchema,
  updateAddressSchema,
  updateProfileSchema,
} from '@petshop/shared';
import { prisma } from '../../database/prisma';
import { AppError } from '../../common/errors';
import { sanitizePlainText, sanitizeSafeUrl } from '../../utils/sanitize';

export class AccountService {
  async getMyProfile(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        phone: true,
        avatarUrl: true,
        emailVerifiedAt: true,
        createdAt: true,
      },
    });
    if (!user) {
      throw new AppError('User not found', 'NOT_FOUND');
    }
    return {
      ...user,
      emailVerified: Boolean(user.emailVerifiedAt),
      createdAt: user.createdAt.toISOString(),
    };
  }

  async updateProfile(userId: string, input: unknown) {
    const parsed = updateProfileSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('Invalid profile input', 'BAD_USER_INPUT', {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const data = parsed.data;
    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        firstName: sanitizePlainText(data.firstName),
        lastName: sanitizePlainText(data.lastName),
        phone: data.phone === '' ? null : (data.phone ?? null),
        ...(data.avatarUrl !== undefined ? { avatarUrl: sanitizeSafeUrl(data.avatarUrl) } : {}),
      },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        phone: true,
        avatarUrl: true,
        emailVerifiedAt: true,
        createdAt: true,
      },
    });

    return {
      ...updated,
      emailVerified: Boolean(updated.emailVerifiedAt),
      createdAt: updated.createdAt.toISOString(),
    };
  }

  async listAddresses(userId: string) {
    return prisma.address.findMany({
      where: { userId },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async createAddress(userId: string, input: unknown) {
    const parsed = addressSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('Invalid address input', 'BAD_USER_INPUT', {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const data = parsed.data;

    return prisma.$transaction(async (tx) => {
      const existingCount = await tx.address.count({ where: { userId } });
      const shouldBeDefault = data.isDefault || existingCount === 0;

      if (shouldBeDefault) {
        await tx.address.updateMany({
          where: { userId, isDefault: true },
          data: { isDefault: false },
        });
      }

      return tx.address.create({
        data: {
          userId,
          label: data.label ?? null,
          addressType: data.addressType,
          recipient: data.recipient,
          phone: data.phone,
          streetLine1: data.streetLine1,
          streetLine2: data.streetLine2 ?? null,
          city: data.city,
          state: data.state,
          postalCode: data.postalCode,
          country: data.country,
          isDefault: shouldBeDefault,
        },
      });
    });
  }

  async updateAddress(userId: string, addressId: string, input: unknown) {
    const parsed = updateAddressSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('Invalid address update input', 'BAD_USER_INPUT', {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const existing = await prisma.address.findUnique({ where: { id: addressId } });
    if (!existing || existing.userId !== userId) {
      throw new AppError('Address not found', 'NOT_FOUND');
    }

    const data = parsed.data;
    const effectiveCountry = data.country ?? existing.country;
    const effectivePostal = data.postalCode ?? existing.postalCode;
    if (effectiveCountry === 'IN' && !indianPinRegex.test(effectivePostal)) {
      throw new AppError('Indian PIN code must be 6 digits (cannot start with 0)', 'BAD_USER_INPUT');
    }

    return prisma.$transaction(async (tx) => {
      if (data.isDefault) {
        await tx.address.updateMany({
          where: { userId, isDefault: true },
          data: { isDefault: false },
        });
      }

      return tx.address.update({
        where: { id: addressId },
        data: {
          ...(data.label !== undefined ? { label: data.label } : {}),
          ...(data.addressType !== undefined ? { addressType: data.addressType } : {}),
          ...(data.recipient !== undefined ? { recipient: data.recipient } : {}),
          ...(data.phone !== undefined ? { phone: data.phone } : {}),
          ...(data.streetLine1 !== undefined ? { streetLine1: data.streetLine1 } : {}),
          ...(data.streetLine2 !== undefined ? { streetLine2: data.streetLine2 } : {}),
          ...(data.city !== undefined ? { city: data.city } : {}),
          ...(data.state !== undefined ? { state: data.state } : {}),
          ...(data.postalCode !== undefined ? { postalCode: data.postalCode } : {}),
          ...(data.country !== undefined ? { country: data.country } : {}),
          ...(data.isDefault !== undefined ? { isDefault: data.isDefault } : {}),
        },
      });
    });
  }

  async deleteAddress(userId: string, addressId: string): Promise<boolean> {
    const existing = await prisma.address.findUnique({ where: { id: addressId } });
    if (!existing || existing.userId !== userId) {
      throw new AppError('Address not found', 'NOT_FOUND');
    }

    await prisma.$transaction(async (tx) => {
      await tx.address.delete({ where: { id: addressId } });
      if (existing.isDefault) {
        const nextAddress = await tx.address.findFirst({
          where: { userId },
          orderBy: { createdAt: 'desc' },
        });
        if (nextAddress) {
          await tx.address.update({
            where: { id: nextAddress.id },
            data: { isDefault: true },
          });
        }
      }
    });

    return true;
  }

  async setDefaultAddress(userId: string, addressId: string) {
    const existing = await prisma.address.findUnique({ where: { id: addressId } });
    if (!existing || existing.userId !== userId) {
      throw new AppError('Address not found', 'NOT_FOUND');
    }

    return prisma.$transaction(async (tx) => {
      await tx.address.updateMany({
        where: { userId, isDefault: true },
        data: { isDefault: false },
      });
      return tx.address.update({
        where: { id: addressId },
        data: { isDefault: true },
      });
    });
  }

  async getMyOrderHistory(userId: string) {
    return prisma.order.findMany({
      where: { userId },
      include: { items: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async subscribeNewsletter(email: string): Promise<boolean> {
    const parsed = newsletterSchema.safeParse({ email });
    if (!parsed.success) {
      throw new AppError('Invalid email address', 'BAD_USER_INPUT');
    }

    await prisma.newsletterSubscriber.upsert({
      where: { email: parsed.data.email },
      update: {},
      create: { email: parsed.data.email },
    });

    return true;
  }
}

export const accountService = new AccountService();
