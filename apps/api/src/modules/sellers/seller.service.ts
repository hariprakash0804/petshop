import { RoleName, SellerStatus, SellerType } from '@prisma/client';
import {
  PermissionKey,
  registerSellerSchema,
  updateSellerProfileSchema,
} from '@petshop/shared';
import { prisma } from '../../database/prisma';
import { AppError } from '../../common/errors';
import { AuthUser, requirePermission } from '../../common/rbac';
import { toSlug } from '../../utils/slug';
import { sanitizePlainText } from '../../utils/sanitize';
import { welfareService } from '../compliance/welfare.service';

export class SellerService {
  async registerSeller(userId: string, input: unknown) {
    const parsed = registerSellerSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('Invalid seller registration input', 'BAD_USER_INPUT', {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const existing = await prisma.sellerProfile.findUnique({ where: { userId } });
    if (existing) {
      throw new AppError('A seller profile already exists for this account', 'CONFLICT');
    }

    const data = parsed.data;
    const issueDate = new Date(data.certificateIssueDate);
    const expiryDate = new Date(data.certificateExpiryDate);

    if (Number.isNaN(issueDate.getTime()) || Number.isNaN(expiryDate.getTime())) {
      throw new AppError('Invalid certificate issue or expiry date', 'BAD_USER_INPUT');
    }
    if (expiryDate <= issueDate) {
      throw new AppError('Certificate expiry date must be after issue date', 'BAD_USER_INPUT');
    }

    welfareService.validateStateCredentials({
      state: data.state,
      certificateNumber: data.certificateNumber,
      certificateAuthority: data.certificateAuthority,
      certificateExpiryDate: expiryDate,
    });

    const baseSlug = toSlug(data.businessName);
    const slugConflict = await prisma.sellerProfile.findUnique({ where: { slug: baseSlug } });
    const slug = slugConflict ? `${baseSlug}-${Date.now().toString(36)}` : baseSlug;

    return prisma.$transaction(async (tx) => {
      const seller = await tx.sellerProfile.create({
        data: {
          userId,
          sellerName: sanitizePlainText(data.sellerName),
          businessName: sanitizePlainText(data.businessName),
          slug,
          sellerType: data.sellerType as SellerType,
          email: data.email,
          phone: data.phone,
          businessAddress: sanitizePlainText(data.businessAddress),
          city: data.city,
          state: data.state,
          postalCode: data.postalCode,
          businessRegistrationNo: data.businessRegistrationNo ?? null,
          certificateNumber: data.certificateNumber,
          certificateAuthority: data.certificateAuthority,
          certificateIssueDate: issueDate,
          certificateExpiryDate: expiryDate,
          welfareDeclarationAccepted: true,
          status: SellerStatus.PENDING,
          canSellProducts: false,
          canSellLivePets: false,
        },
      });

      await tx.sellerDocument.create({
        data: {
          sellerId: seller.id,
          documentType: data.sellerType === 'REGISTERED_BREEDER' ? 'BREEDER_CERT' : 'PET_SHOP_CERT',
          documentNumber: data.certificateNumber,
          issuingAuthority: data.certificateAuthority,
          issueDate,
          expiryDate,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: userId,
          action: 'SELLER_REGISTERED',
          entityType: 'SellerProfile',
          entityId: seller.id,
          metadata: { businessName: seller.businessName, state: seller.state },
        },
      });

      return seller;
    });
  }

  async getMySellerProfile(userId: string) {
    const seller = await prisma.sellerProfile.findUnique({
      where: { userId },
      include: {
        documents: { orderBy: { createdAt: 'desc' } },
        verifications: { orderBy: { reviewedAt: 'desc' } },
      },
    });
    if (!seller) {
      throw new AppError('Seller profile not found', 'NOT_FOUND');
    }
    return seller;
  }

  async updateSellerProfile(userId: string, input: unknown) {
    const parsed = updateSellerProfileSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('Invalid seller profile update input', 'BAD_USER_INPUT', {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const existing = await prisma.sellerProfile.findUnique({ where: { userId } });
    if (!existing) {
      throw new AppError('Seller profile not found', 'NOT_FOUND');
    }

    const data = parsed.data;
    return prisma.sellerProfile.update({
      where: { id: existing.id },
      data: {
        ...(data.sellerName !== undefined ? { sellerName: data.sellerName } : {}),
        ...(data.businessName !== undefined ? { businessName: data.businessName } : {}),
        ...(data.phone !== undefined ? { phone: data.phone } : {}),
        ...(data.businessAddress !== undefined ? { businessAddress: data.businessAddress } : {}),
        ...(data.city !== undefined ? { city: data.city } : {}),
        ...(data.state !== undefined ? { state: data.state } : {}),
        ...(data.postalCode !== undefined ? { postalCode: data.postalCode } : {}),
      },
      include: { documents: true, verifications: true },
    });
  }

  async listSellersForAdmin(actor: AuthUser, status?: SellerStatus) {
    requirePermission(actor, PermissionKey.SELLER_MANAGE);
    return prisma.sellerProfile.findMany({
      where: status ? { status } : {},
      include: { documents: true, verifications: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async verifySeller(
    actor: AuthUser,
    sellerId: string,
    options: { productsApproved: boolean; livePetsApproved: boolean; notes?: string },
  ) {
    requirePermission(actor, PermissionKey.SELLER_MANAGE);

    const seller = await prisma.sellerProfile.findUnique({ where: { id: sellerId } });
    if (!seller) {
      throw new AppError('Seller not found', 'NOT_FOUND');
    }

    if (options.livePetsApproved) {
      welfareService.validateStateCredentials({
        state: seller.state,
        certificateNumber: seller.certificateNumber,
        certificateAuthority: seller.certificateAuthority,
        certificateExpiryDate: seller.certificateExpiryDate,
      });
    }

    const sellerRole = await prisma.role.findUnique({ where: { name: RoleName.SELLER } });
    if (!sellerRole) {
      throw new AppError('SELLER role not configured', 'INTERNAL_SERVER_ERROR');
    }

    return prisma.$transaction(async (tx) => {
      const updated = await tx.sellerProfile.update({
        where: { id: sellerId },
        data: {
          status: SellerStatus.APPROVED,
          canSellProducts: options.productsApproved,
          canSellLivePets: options.livePetsApproved,
        },
      });

      await tx.userRole.upsert({
        where: { userId_roleId: { userId: seller.userId, roleId: sellerRole.id } },
        update: {},
        create: { userId: seller.userId, roleId: sellerRole.id },
      });

      await tx.sellerDocument.updateMany({
        where: { sellerId, verifiedAt: null },
        data: { verifiedAt: new Date() },
      });

      await tx.sellerVerification.create({
        data: {
          sellerId,
          status: SellerStatus.APPROVED,
          reviewedById: actor.id,
          notes: options.notes ?? 'Verified by admin',
          productsApproved: options.productsApproved,
          livePetsApproved: options.livePetsApproved,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: 'SELLER_VERIFIED',
          entityType: 'SellerProfile',
          entityId: sellerId,
          metadata: options,
        },
      });

      await tx.notification.create({
        data: {
          userId: seller.userId,
          type: 'SELLER_VERIFICATION',
          title: 'Seller Account Approved',
          message: `Your seller account "${seller.businessName}" is now approved.`,
        },
      });

      return updated;
    });
  }

  async rejectSeller(actor: AuthUser, sellerId: string, reason: string) {
    requirePermission(actor, PermissionKey.SELLER_MANAGE);
    const seller = await prisma.sellerProfile.findUnique({ where: { id: sellerId } });
    if (!seller) {
      throw new AppError('Seller not found', 'NOT_FOUND');
    }

    return prisma.$transaction(async (tx) => {
      const updated = await tx.sellerProfile.update({
        where: { id: sellerId },
        data: {
          status: SellerStatus.REJECTED,
          canSellProducts: false,
          canSellLivePets: false,
        },
      });

      await tx.sellerVerification.create({
        data: {
          sellerId,
          status: SellerStatus.REJECTED,
          reviewedById: actor.id,
          notes: reason,
        },
      });

      return updated;
    });
  }

  async suspendSeller(actor: AuthUser, sellerId: string, reason: string) {
    requirePermission(actor, PermissionKey.SELLER_MANAGE);
    const seller = await prisma.sellerProfile.findUnique({ where: { id: sellerId } });
    if (!seller) {
      throw new AppError('Seller not found', 'NOT_FOUND');
    }

    return prisma.$transaction(async (tx) => {
      const updated = await tx.sellerProfile.update({
        where: { id: sellerId },
        data: {
          status: SellerStatus.SUSPENDED,
          canSellProducts: false,
          canSellLivePets: false,
        },
      });

      await tx.livePetListing.updateMany({
        where: { sellerId },
        data: { status: 'SUSPENDED' },
      });

      await tx.sellerVerification.create({
        data: {
          sellerId,
          status: SellerStatus.SUSPENDED,
          reviewedById: actor.id,
          notes: reason,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: 'SELLER_SUSPENDED',
          entityType: 'SellerProfile',
          entityId: sellerId,
          metadata: { reason },
        },
      });

      return updated;
    });
  }

  async getMySellerOrders(userId: string) {
    const seller = await this.getMySellerProfile(userId);
    return prisma.sellerOrder.findMany({
      where: { sellerId: seller.id },
      include: { items: true, commission: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getMySellerEarnings(userId: string) {
    const seller = await this.getMySellerProfile(userId);
    const [commissions, payouts] = await Promise.all([
      prisma.sellerCommission.findMany({
        where: { sellerId: seller.id },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.payout.findMany({
        where: { sellerId: seller.id },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    let totalGross = 0;
    let totalCommission = 0;
    let totalNet = 0;
    let eligibleForPayout = 0;
    let pendingFulfillment = 0;

    for (const c of commissions) {
      const commAmt = Number(c.commissionAmount);
      const netAmt = Number(c.netEarnings);
      totalCommission += commAmt;
      totalNet += netAmt;
      totalGross += commAmt + netAmt;
      if (!c.payoutId) {
        if (c.isEligible) {
          eligibleForPayout += netAmt;
        } else {
          pendingFulfillment += netAmt;
        }
      }
    }

    return {
      totalGross: Number(totalGross.toFixed(2)),
      totalCommission: Number(totalCommission.toFixed(2)),
      totalNetEarnings: Number(totalNet.toFixed(2)),
      eligibleForPayout: Number(eligibleForPayout.toFixed(2)),
      pendingFulfillment: Number(pendingFulfillment.toFixed(2)),
      payouts,
    };
  }
}

export const sellerService = new SellerService();
