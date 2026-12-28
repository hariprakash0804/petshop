import { LivePetStatus, SellerStatus } from '@prisma/client';
import { prisma } from '../../database/prisma';
import { AppError } from '../../common/errors';

export interface WelfareComplianceConfig {
  prohibitedSpecies: string[];
  permittedSpeciesMinAgeWeeks: Record<string, number>;
  expiryWarningDays: number;
}

export const DEFAULT_WELFARE_CONFIG: WelfareComplianceConfig = {
  prohibitedSpecies: [
    'TIGER',
    'LEOPARD',
    'ELEPHANT',
    'PEACOCK',
    'TORTOISE',
    'TURTLE',
    'INDIAN_STAR_TORTOISE',
    'INDIAN_RINGNECK_PARROT',
    'ALEXANDRINE_PARAKEET',
    'MONKEY',
    'MACAQUE',
    'SNAKE',
    'COBRA',
    'PYTHON',
    'OWL',
    'MONGOOSE',
    'CIVET',
    'DEER',
  ],
  permittedSpeciesMinAgeWeeks: {
    DOG: 8,
    CAT: 8,
    BIRD: 6,
    FISH: 0,
    RABBIT: 8,
    HAMSTER: 4,
    GUINEA_PIG: 4,
  },
  expiryWarningDays: 30,
};

function normalizeSpecies(raw: string): string {
  const upper = raw.trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (upper === 'DOGS') return 'DOG';
  if (upper === 'CATS') return 'CAT';
  if (upper === 'BIRDS') return 'BIRD';
  if (upper === 'RABBITS') return 'RABBIT';
  if (upper === 'HAMSTERS') return 'HAMSTER';
  return upper;
}

export class WelfareComplianceService {
  constructor(private readonly config: WelfareComplianceConfig = DEFAULT_WELFARE_CONFIG) {}

  validateSpeciesAndAge(speciesRaw: string, ageWeeks: number): string {
    const species = normalizeSpecies(speciesRaw);

    const isProhibited = this.config.prohibitedSpecies.some(
      (p) => species === p || species.includes(p),
    );
    if (isProhibited) {
      throw new AppError(
        `Listing prohibited or protected wildlife species (${speciesRaw}) is strictly forbidden`,
        'BAD_USER_INPUT',
      );
    }

    const minAge = this.config.permittedSpeciesMinAgeWeeks[species];
    if (minAge === undefined) {
      throw new AppError(
        `Species "${speciesRaw}" is not in the permitted live-pet registry`,
        'BAD_USER_INPUT',
      );
    }

    if (ageWeeks < minAge) {
      throw new AppError(
        `Minimum permitted age for ${species} is ${minAge} weeks (provided: ${ageWeeks} weeks)`,
        'BAD_USER_INPUT',
      );
    }

    return species;
  }

  validateStateCredentials(params: {
    state: string;
    certificateNumber: string;
    certificateAuthority: string;
    certificateExpiryDate: Date;
  }): void {
    if (params.certificateExpiryDate <= new Date()) {
      throw new AppError(
        'Seller registration certificate has expired. Live-animal privileges cannot be granted.',
        'BAD_USER_INPUT',
      );
    }

    const normalizedState = params.state.trim().toUpperCase();
    if (normalizedState === 'TAMIL NADU' || normalizedState === 'TN') {
      if (!params.certificateNumber || params.certificateNumber.trim().length < 4) {
        throw new AppError(
          'Tamil Nadu sellers must provide a valid TNAWB / State Pet Shop or Breeder registration number',
          'BAD_USER_INPUT',
        );
      }
    }
  }

  validateListingCompliance(params: {
    species: string;
    ageWeeks: number;
    isPregnant: boolean;
    isDiseased: boolean;
    veterinaryCertificateRef: string;
    welfareDeclarationAccepted: boolean;
    sellerStatus: SellerStatus;
    canSellLivePets: boolean;
    certificateExpiryDate: Date;
  }): string {
    if (params.sellerStatus !== SellerStatus.APPROVED || !params.canSellLivePets) {
      throw new AppError(
        'Only verified sellers with approved live-pet privileges can create animal listings',
        'FORBIDDEN',
      );
    }

    if (params.certificateExpiryDate <= new Date()) {
      throw new AppError(
        'Your seller registration certificate has expired. Renew credentials before listing live pets.',
        'FORBIDDEN',
      );
    }

    if (!params.welfareDeclarationAccepted) {
      throw new AppError('Seller welfare declaration must be accepted', 'BAD_USER_INPUT');
    }

    if (!params.veterinaryCertificateRef || params.veterinaryCertificateRef.trim().length < 3) {
      throw new AppError('Valid veterinary health certificate reference is required', 'BAD_USER_INPUT');
    }

    if (params.isPregnant) {
      throw new AppError('Sale of pregnant animals is prohibited under welfare rules', 'BAD_USER_INPUT');
    }

    if (params.isDiseased) {
      throw new AppError('Diseased or unfit animals cannot be listed for sale', 'BAD_USER_INPUT');
    }

    return this.validateSpeciesAndAge(params.species, params.ageWeeks);
  }

  async enforceExpiredCredentials(): Promise<{ expiredSellersCount: number }> {
    const now = new Date();
    const expiredSellers = await prisma.sellerProfile.findMany({
      where: {
        certificateExpiryDate: { lte: now },
        OR: [{ canSellLivePets: true }, { status: SellerStatus.APPROVED }],
      },
      select: { id: true, userId: true },
    });

    if (expiredSellers.length === 0) {
      return { expiredSellersCount: 0 };
    }

    const sellerIds = expiredSellers.map((s) => s.id);

    await prisma.$transaction(async (tx) => {
      await tx.sellerProfile.updateMany({
        where: { id: { in: sellerIds } },
        data: {
          canSellLivePets: false,
          status: SellerStatus.EXPIRED,
        },
      });

      await tx.livePetListing.updateMany({
        where: {
          sellerId: { in: sellerIds },
          status: { in: [LivePetStatus.APPROVED, LivePetStatus.AVAILABLE, LivePetStatus.PENDING_REVIEW] },
        },
        data: { status: LivePetStatus.SUSPENDED },
      });

      for (const s of expiredSellers) {
        await tx.notification.create({
          data: {
            userId: s.userId,
            type: 'COMPLIANCE_EXPIRY',
            title: 'Seller Certificate Expired',
            message:
              'Your mandatory registration certificate has expired. Live-pet selling privileges have been suspended until renewed.',
          },
        });
      }
    });

    return { expiredSellersCount: expiredSellers.length };
  }

  async getExpiringCertificates() {
    const now = new Date();
    const warningCutoff = new Date(
      now.getTime() + this.config.expiryWarningDays * 24 * 60 * 60 * 1000,
    );

    return prisma.sellerProfile.findMany({
      where: {
        certificateExpiryDate: { lte: warningCutoff },
        status: { in: [SellerStatus.APPROVED, SellerStatus.EXPIRED] },
      },
      orderBy: { certificateExpiryDate: 'asc' },
    });
  }
}

export const welfareService = new WelfareComplianceService();
