import {
  LivePetStatus,
  PetGender,
  PetPurchaseStatus,
  Prisma,
  SellerStatus,
  WelfareReportStatus,
} from '@prisma/client';
import {
  PermissionKey,
  createPetListingSchema,
  createPetPurchaseRequestSchema,
  reportPetListingSchema,
  submitPetEnquirySchema,
  updatePetListingSchema,
} from '@petshop/shared';
import { prisma } from '../../database/prisma';
import { AppError } from '../../common/errors';
import { AuthUser, requirePermission } from '../../common/rbac';
import { toSlug } from '../../utils/slug';
import { welfareService } from '../compliance/welfare.service';

export interface PetListingFilterInput {
  species?: string;
  breed?: string;
  city?: string;
  state?: string;
  gender?: PetGender;
  minAgeWeeks?: number;
  maxAgeWeeks?: number;
  minPrice?: number;
  maxPrice?: number;
  search?: string;
}

const petListingInclude = {
  seller: true,
  healthRecords: { orderBy: { checkupDate: 'desc' as const } },
  vaccinationRecords: { orderBy: { administered: 'desc' as const } },
};

export class PetService {
  private async getVerifiedSellerForUser(userId: string) {
    const seller = await prisma.sellerProfile.findUnique({ where: { userId } });
    if (!seller) {
      throw new AppError('Seller profile not found', 'FORBIDDEN');
    }
    return seller;
  }

  async createPetListing(userId: string, input: unknown) {
    const parsed = createPetListingSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('Invalid pet listing input', 'BAD_USER_INPUT', {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const seller = await this.getVerifiedSellerForUser(userId);
    const data = parsed.data;

    const normalizedSpecies = welfareService.validateListingCompliance({
      species: data.species,
      ageWeeks: data.ageWeeks,
      isPregnant: data.isPregnant,
      isDiseased: data.isDiseased,
      veterinaryCertificateRef: data.veterinaryCertificateRef,
      welfareDeclarationAccepted: data.welfareDeclarationAccepted,
      sellerStatus: seller.status,
      canSellLivePets: seller.canSellLivePets,
      certificateExpiryDate: seller.certificateExpiryDate,
    });

    const slug = `${toSlug(`${data.petName}-${data.breed}`)}-${Date.now().toString(36)}`;

    return prisma.$transaction(async (tx) => {
      const listing = await tx.livePetListing.create({
        data: {
          sellerId: seller.id,
          petName: data.petName,
          slug,
          species: normalizedSpecies,
          breed: data.breed,
          gender: data.gender as PetGender,
          dateOfBirth: data.dateOfBirth ? new Date(data.dateOfBirth) : null,
          ageWeeks: data.ageWeeks,
          description: data.description,
          imageUrls: data.imageUrls as Prisma.InputJsonValue,
          videoUrl: data.videoUrl ?? null,
          healthStatus: data.healthStatus,
          veterinaryCertificateRef: data.veterinaryCertificateRef,
          microchipId: data.microchipId ?? null,
          locationCity: data.locationCity,
          locationState: data.locationState,
          askingPrice: data.askingPrice,
          isPregnant: data.isPregnant,
          isDiseased: data.isDiseased,
          welfareDeclarationAccepted: true,
          status: LivePetStatus.DRAFT,
        },
        include: petListingInclude,
      });

      await tx.auditLog.create({
        data: {
          actorId: userId,
          action: 'PET_LISTING_CREATED',
          entityType: 'LivePetListing',
          entityId: listing.id,
          metadata: { species: normalizedSpecies, breed: data.breed },
        },
      });

      return listing;
    });
  }

  async updatePetListing(userId: string, listingId: string, input: unknown) {
    const parsed = updatePetListingSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('Invalid pet listing update input', 'BAD_USER_INPUT', {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const seller = await this.getVerifiedSellerForUser(userId);
    const existing = await prisma.livePetListing.findUnique({ where: { id: listingId } });
    if (!existing || existing.sellerId !== seller.id) {
      throw new AppError('Pet listing not found', 'NOT_FOUND');
    }

    if (existing.status === LivePetStatus.SOLD) {
      throw new AppError('Sold pet listings cannot be modified', 'BAD_USER_INPUT');
    }

    const data = parsed.data;
    const effectiveSpecies = data.species ?? existing.species;
    const effectiveAge = data.ageWeeks ?? existing.ageWeeks;
    const normalizedSpecies = welfareService.validateSpeciesAndAge(effectiveSpecies, effectiveAge);

    if (data.isPregnant) {
      throw new AppError('Pregnant animals cannot be listed for sale', 'BAD_USER_INPUT');
    }
    if (data.isDiseased) {
      throw new AppError('Diseased animals cannot be listed for sale', 'BAD_USER_INPUT');
    }

    return prisma.livePetListing.update({
      where: { id: listingId },
      data: {
        ...(data.petName !== undefined ? { petName: data.petName } : {}),
        species: normalizedSpecies,
        ...(data.breed !== undefined ? { breed: data.breed } : {}),
        ...(data.gender !== undefined ? { gender: data.gender as PetGender } : {}),
        ...(data.ageWeeks !== undefined ? { ageWeeks: data.ageWeeks } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(data.imageUrls !== undefined
          ? { imageUrls: data.imageUrls as Prisma.InputJsonValue }
          : {}),
        ...(data.healthStatus !== undefined ? { healthStatus: data.healthStatus } : {}),
        ...(data.veterinaryCertificateRef !== undefined
          ? { veterinaryCertificateRef: data.veterinaryCertificateRef }
          : {}),
        ...(data.locationCity !== undefined ? { locationCity: data.locationCity } : {}),
        ...(data.locationState !== undefined ? { locationState: data.locationState } : {}),
        ...(data.askingPrice !== undefined ? { askingPrice: data.askingPrice } : {}),
      },
      include: petListingInclude,
    });
  }

  async submitPetListing(userId: string, listingId: string) {
    const seller = await this.getVerifiedSellerForUser(userId);
    const listing = await prisma.livePetListing.findUnique({ where: { id: listingId } });
    if (!listing || listing.sellerId !== seller.id) {
      throw new AppError('Pet listing not found', 'NOT_FOUND');
    }

    welfareService.validateListingCompliance({
      species: listing.species,
      ageWeeks: listing.ageWeeks,
      isPregnant: listing.isPregnant,
      isDiseased: listing.isDiseased,
      veterinaryCertificateRef: listing.veterinaryCertificateRef,
      welfareDeclarationAccepted: listing.welfareDeclarationAccepted,
      sellerStatus: seller.status,
      canSellLivePets: seller.canSellLivePets,
      certificateExpiryDate: seller.certificateExpiryDate,
    });

    return prisma.livePetListing.update({
      where: { id: listingId },
      data: { status: LivePetStatus.PENDING_REVIEW },
      include: petListingInclude,
    });
  }

  async withdrawPetListing(userId: string, listingId: string) {
    const seller = await this.getVerifiedSellerForUser(userId);
    const listing = await prisma.livePetListing.findUnique({ where: { id: listingId } });
    if (!listing || listing.sellerId !== seller.id) {
      throw new AppError('Pet listing not found', 'NOT_FOUND');
    }
    if (listing.status === LivePetStatus.SOLD) {
      throw new AppError('Cannot withdraw a sold pet listing', 'BAD_USER_INPUT');
    }

    return prisma.livePetListing.update({
      where: { id: listingId },
      data: { status: LivePetStatus.WITHDRAWN },
      include: petListingInclude,
    });
  }

  async mySellerListings(userId: string) {
    const seller = await this.getVerifiedSellerForUser(userId);
    return prisma.livePetListing.findMany({
      where: { sellerId: seller.id },
      include: petListingInclude,
      orderBy: { createdAt: 'desc' },
    });
  }

  async listPublicPetListings(filter: PetListingFilterInput = {}, page = 1, pageSize = 12) {
    const take = Math.min(48, Math.max(1, pageSize));
    const skip = (Math.max(1, page) - 1) * take;

    const where: Prisma.LivePetListingWhereInput = {
      status: LivePetStatus.AVAILABLE,
      seller: {
        status: SellerStatus.APPROVED,
        canSellLivePets: true,
        certificateExpiryDate: { gt: new Date() },
      },
    };

    if (filter.species) {
      where.species = { equals: filter.species.trim().toUpperCase(), mode: 'insensitive' };
    }
    if (filter.breed) {
      where.breed = { contains: filter.breed.trim(), mode: 'insensitive' };
    }
    if (filter.city) {
      where.locationCity = { contains: filter.city.trim(), mode: 'insensitive' };
    }
    if (filter.state) {
      where.locationState = { contains: filter.state.trim(), mode: 'insensitive' };
    }
    if (filter.gender) {
      where.gender = filter.gender;
    }
    if (filter.minAgeWeeks !== undefined || filter.maxAgeWeeks !== undefined) {
      where.ageWeeks = {
        ...(filter.minAgeWeeks !== undefined ? { gte: filter.minAgeWeeks } : {}),
        ...(filter.maxAgeWeeks !== undefined ? { lte: filter.maxAgeWeeks } : {}),
      };
    }
    if (filter.minPrice !== undefined || filter.maxPrice !== undefined) {
      where.askingPrice = {
        ...(filter.minPrice !== undefined ? { gte: filter.minPrice } : {}),
        ...(filter.maxPrice !== undefined ? { lte: filter.maxPrice } : {}),
      };
    }
    if (filter.search && filter.search.trim()) {
      const q = filter.search.trim();
      where.OR = [
        { petName: { contains: q, mode: 'insensitive' } },
        { breed: { contains: q, mode: 'insensitive' } },
        { locationCity: { contains: q, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await Promise.all([
      prisma.livePetListing.findMany({
        where,
        include: petListingInclude,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      prisma.livePetListing.count({ where }),
    ]);

    return {
      items,
      total,
      page,
      pageSize: take,
      totalPages: Math.max(1, Math.ceil(total / take)),
    };
  }

  async getPublicPetListingBySlug(slug: string) {
    const listing = await prisma.livePetListing.findUnique({
      where: { slug },
      include: petListingInclude,
    });
    if (
      !listing ||
      (listing.status !== LivePetStatus.AVAILABLE && listing.status !== LivePetStatus.RESERVED) ||
      listing.seller.status !== SellerStatus.APPROVED ||
      !listing.seller.canSellLivePets
    ) {
      throw new AppError('Pet listing not found', 'NOT_FOUND');
    }
    return listing;
  }

  async submitPetEnquiry(userId: string, input: unknown) {
    const parsed = submitPetEnquirySchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('Invalid enquiry input', 'BAD_USER_INPUT', {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const listing = await prisma.livePetListing.findUnique({
      where: { id: parsed.data.listingId },
      include: { seller: true },
    });
    if (!listing || listing.status !== LivePetStatus.AVAILABLE) {
      throw new AppError('Pet listing is not available for enquiries', 'NOT_FOUND');
    }

    return prisma.petEnquiry.create({
      data: {
        listingId: listing.id,
        userId,
        message: parsed.data.message,
        phone: parsed.data.phone ?? null,
      },
    });
  }

  async createPetPurchaseRequest(userId: string, input: unknown) {
    const parsed = createPetPurchaseRequestSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('Invalid purchase request input', 'BAD_USER_INPUT', {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const listing = await prisma.livePetListing.findUnique({
      where: { id: parsed.data.listingId },
      include: { seller: true },
    });
    if (!listing || listing.status !== LivePetStatus.AVAILABLE) {
      throw new AppError('Pet listing is not available for purchase requests', 'BAD_USER_INPUT');
    }
    if (listing.seller.userId === userId) {
      throw new AppError('Sellers cannot submit purchase requests for their own pets', 'BAD_USER_INPUT');
    }

    return prisma.petPurchaseRequest.create({
      data: {
        listingId: listing.id,
        buyerId: userId,
        suitabilityNotes: parsed.data.suitabilityNotes,
        proposedHandoverCity: parsed.data.proposedHandoverCity,
        status: PetPurchaseStatus.REQUESTED,
      },
      include: { listing: true, handover: true },
    });
  }

  async getSellerPurchaseRequests(userId: string) {
    const seller = await this.getVerifiedSellerForUser(userId);
    return prisma.petPurchaseRequest.findMany({
      where: { listing: { sellerId: seller.id } },
      include: {
        listing: true,
        buyer: { select: { id: true, firstName: true, lastName: true, email: true } },
        handover: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async updatePetPurchaseRequest(
    userId: string,
    requestId: string,
    input: {
      status: 'SELLER_REVIEWING' | 'CONFIRMED' | 'HANDOVER_SCHEDULED' | 'REJECTED';
      sellerNotes?: string;
      handoverLocation?: string;
      scheduledAt?: string;
    },
  ) {
    const seller = await this.getVerifiedSellerForUser(userId);
    const reqRecord = await prisma.petPurchaseRequest.findUnique({
      where: { id: requestId },
      include: { listing: true },
    });
    if (!reqRecord || reqRecord.listing.sellerId !== seller.id) {
      throw new AppError('Purchase request not found', 'NOT_FOUND');
    }

    return prisma.$transaction(async (tx) => {
      const updated = await tx.petPurchaseRequest.update({
        where: { id: requestId },
        data: {
          status: input.status as PetPurchaseStatus,
          ...(input.sellerNotes !== undefined ? { sellerNotes: input.sellerNotes } : {}),
        },
        include: { listing: true, handover: true },
      });

      if (input.status === 'CONFIRMED' || input.status === 'HANDOVER_SCHEDULED') {
        await tx.livePetListing.update({
          where: { id: reqRecord.listingId },
          data: { status: LivePetStatus.RESERVED },
        });
      }

      if (input.status === 'HANDOVER_SCHEDULED' && input.handoverLocation && input.scheduledAt) {
        await tx.petHandover.upsert({
          where: { purchaseRequestId: requestId },
          update: {
            handoverLocation: input.handoverLocation,
            scheduledAt: new Date(input.scheduledAt),
          },
          create: {
            purchaseRequestId: requestId,
            handoverLocation: input.handoverLocation,
            scheduledAt: new Date(input.scheduledAt),
          },
        });
      }

      return updated;
    });
  }

  async confirmPetHandover(userId: string, purchaseRequestId: string, handoverNotes?: string) {
    const seller = await this.getVerifiedSellerForUser(userId);
    const reqRecord = await prisma.petPurchaseRequest.findUnique({
      where: { id: purchaseRequestId },
      include: { listing: true, handover: true },
    });

    if (!reqRecord || reqRecord.listing.sellerId !== seller.id) {
      throw new AppError('Purchase request not found', 'NOT_FOUND');
    }

    if (reqRecord.status === PetPurchaseStatus.COMPLETED) {
      throw new AppError('Handover has already been completed', 'CONFLICT');
    }

    return prisma.$transaction(async (tx) => {
      const now = new Date();
      await tx.petHandover.upsert({
        where: { purchaseRequestId },
        update: {
          confirmedBySellerAt: now,
          ...(handoverNotes ? { handoverNotes } : {}),
        },
        create: {
          purchaseRequestId,
          handoverLocation: reqRecord.proposedHandoverCity,
          scheduledAt: now,
          confirmedBySellerAt: now,
          handoverNotes: handoverNotes ?? 'Welfare-compliant handover confirmed by seller',
        },
      });

      await tx.livePetListing.update({
        where: { id: reqRecord.listingId },
        data: { status: LivePetStatus.SOLD },
      });

      const updatedReq = await tx.petPurchaseRequest.update({
        where: { id: purchaseRequestId },
        data: { status: PetPurchaseStatus.COMPLETED },
        include: { listing: true, handover: true },
      });

      await tx.petOwnershipRecord.create({
        data: {
          listingId: reqRecord.listingId,
          sellerId: seller.id,
          buyerId: reqRecord.buyerId,
          microchipId: reqRecord.listing.microchipId,
          certificateNumber: reqRecord.listing.veterinaryCertificateRef,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: userId,
          action: 'PET_HANDOVER_CONFIRMED',
          entityType: 'LivePetListing',
          entityId: reqRecord.listingId,
          metadata: { buyerId: reqRecord.buyerId, purchaseRequestId },
        },
      });

      return updatedReq;
    });
  }

  async reportPetListing(userId: string, input: unknown) {
    const parsed = reportPetListingSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('Invalid welfare report input', 'BAD_USER_INPUT');
    }

    const listing = await prisma.livePetListing.findUnique({
      where: { id: parsed.data.listingId },
    });
    if (!listing) {
      throw new AppError('Pet listing not found', 'NOT_FOUND');
    }

    return prisma.petWelfareReport.create({
      data: {
        listingId: listing.id,
        reporterId: userId,
        reason: parsed.data.reason,
        details: parsed.data.details,
        status: WelfareReportStatus.OPEN,
      },
    });
  }

  // Admin Moderation
  async adminListPendingPetListings(actor: AuthUser) {
    requirePermission(actor, PermissionKey.PET_LISTING_MODERATE);
    return prisma.livePetListing.findMany({
      where: { status: { in: [LivePetStatus.PENDING_REVIEW, LivePetStatus.AVAILABLE, LivePetStatus.SUSPENDED] } },
      include: petListingInclude,
      orderBy: { createdAt: 'desc' },
    });
  }

  async approvePetListing(actor: AuthUser, listingId: string, notes?: string) {
    requirePermission(actor, PermissionKey.PET_LISTING_MODERATE);
    const listing = await prisma.livePetListing.findUnique({
      where: { id: listingId },
      include: { seller: true },
    });
    if (!listing) {
      throw new AppError('Pet listing not found', 'NOT_FOUND');
    }

    welfareService.validateListingCompliance({
      species: listing.species,
      ageWeeks: listing.ageWeeks,
      isPregnant: listing.isPregnant,
      isDiseased: listing.isDiseased,
      veterinaryCertificateRef: listing.veterinaryCertificateRef,
      welfareDeclarationAccepted: listing.welfareDeclarationAccepted,
      sellerStatus: listing.seller.status,
      canSellLivePets: listing.seller.canSellLivePets,
      certificateExpiryDate: listing.seller.certificateExpiryDate,
    });

    return prisma.$transaction(async (tx) => {
      const updated = await tx.livePetListing.update({
        where: { id: listingId },
        data: { status: LivePetStatus.AVAILABLE },
        include: petListingInclude,
      });

      await tx.petListingModeration.create({
        data: {
          listingId,
          moderatorId: actor.id,
          action: 'APPROVED',
          reason: notes ?? 'Approved for public marketplace',
        },
      });

      return updated;
    });
  }

  async rejectPetListing(actor: AuthUser, listingId: string, reason: string) {
    requirePermission(actor, PermissionKey.PET_LISTING_MODERATE);
    return prisma.$transaction(async (tx) => {
      const updated = await tx.livePetListing.update({
        where: { id: listingId },
        data: { status: LivePetStatus.REJECTED },
        include: petListingInclude,
      });
      await tx.petListingModeration.create({
        data: { listingId, moderatorId: actor.id, action: 'REJECTED', reason },
      });
      return updated;
    });
  }

  async suspendPetListing(actor: AuthUser, listingId: string, reason: string) {
    requirePermission(actor, PermissionKey.PET_LISTING_MODERATE);
    return prisma.$transaction(async (tx) => {
      const updated = await tx.livePetListing.update({
        where: { id: listingId },
        data: { status: LivePetStatus.SUSPENDED },
        include: petListingInclude,
      });
      await tx.petListingModeration.create({
        data: { listingId, moderatorId: actor.id, action: 'SUSPENDED', reason },
      });
      return updated;
    });
  }

  async reviewPetWelfareReport(
    actor: AuthUser,
    reportId: string,
    status: WelfareReportStatus,
    resolutionNote: string,
    suspendListing = false,
  ) {
    requirePermission(actor, PermissionKey.WELFARE_REPORT_REVIEW);
    const report = await prisma.petWelfareReport.findUnique({ where: { id: reportId } });
    if (!report) {
      throw new AppError('Welfare report not found', 'NOT_FOUND');
    }

    return prisma.$transaction(async (tx) => {
      const updated = await tx.petWelfareReport.update({
        where: { id: reportId },
        data: {
          status,
          resolutionNote,
          reviewedById: actor.id,
        },
      });

      if (suspendListing) {
        await tx.livePetListing.update({
          where: { id: report.listingId },
          data: { status: LivePetStatus.SUSPENDED },
        });
      }

      return updated;
    });
  }
}

export const petService = new PetService();
