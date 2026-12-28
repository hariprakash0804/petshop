import { PetGender, WelfareReportStatus } from '@prisma/client';
import { requireAuth } from '../../common/rbac';
import { PetListingFilterInput, petService } from './pet.service';
import type { GraphQLContext } from '../../app';

export const petTypeDefs = /* GraphQL */ `
  enum PetGender {
    MALE
    FEMALE
    UNKNOWN
  }

  enum LivePetStatus {
    DRAFT
    PENDING_REVIEW
    APPROVED
    REJECTED
    AVAILABLE
    RESERVED
    SOLD
    WITHDRAWN
    SUSPENDED
  }

  enum PetPurchaseStatus {
    REQUESTED
    SELLER_REVIEWING
    CONFIRMED
    HANDOVER_SCHEDULED
    COMPLETED
    REJECTED
    CANCELLED
  }

  enum WelfareReportStatus {
    OPEN
    UNDER_INVESTIGATION
    RESOLVED
    DISMISSED
  }

  type PetHealthRecord {
    id: ID!
    vetName: String!
    clinicName: String!
    checkupDate: String!
    summary: String!
    dewormed: Boolean!
  }

  type PetVaccinationRecord {
    id: ID!
    vaccineName: String!
    doseNumber: Int!
    administered: String!
    nextDueDate: String
  }

  type LivePetListing {
    id: ID!
    sellerId: ID!
    petName: String!
    slug: String!
    species: String!
    breed: String!
    gender: PetGender!
    ageWeeks: Int!
    description: String!
    imageUrls: [String!]!
    videoUrl: String
    healthStatus: String!
    veterinaryCertificateRef: String!
    microchipId: String
    locationCity: String!
    locationState: String!
    askingPrice: Float!
    status: LivePetStatus!
    createdAt: String!
    seller: SellerProfile!
    healthRecords: [PetHealthRecord!]!
    vaccinationRecords: [PetVaccinationRecord!]!
  }

  type PaginatedPetListings {
    items: [LivePetListing!]!
    total: Int!
    page: Int!
    pageSize: Int!
    totalPages: Int!
  }

  type PetEnquiry {
    id: ID!
    listingId: ID!
    message: String!
    phone: String
    createdAt: String!
  }

  type PetHandover {
    id: ID!
    handoverLocation: String!
    scheduledAt: String!
    confirmedBySellerAt: String
  }

  type PetPurchaseRequest {
    id: ID!
    listingId: ID!
    suitabilityNotes: String!
    proposedHandoverCity: String!
    status: PetPurchaseStatus!
    sellerNotes: String
    createdAt: String!
    listing: LivePetListing!
    handover: PetHandover
  }

  type PetWelfareReport {
    id: ID!
    listingId: ID!
    reason: String!
    details: String!
    status: WelfareReportStatus!
    resolutionNote: String
    createdAt: String!
  }

  input PetListingFilterInput {
    species: String
    breed: String
    city: String
    state: String
    gender: PetGender
    minAgeWeeks: Int
    maxAgeWeeks: Int
    minPrice: Float
    maxPrice: Float
    search: String
  }

  input CreatePetListingInput {
    petName: String!
    species: String!
    breed: String!
    gender: PetGender = UNKNOWN
    dateOfBirth: String
    ageWeeks: Int!
    description: String!
    imageUrls: [String!]!
    videoUrl: String
    healthStatus: String!
    veterinaryCertificateRef: String!
    microchipId: String
    locationCity: String!
    locationState: String!
    askingPrice: Float!
    isPregnant: Boolean = false
    isDiseased: Boolean = false
    welfareDeclarationAccepted: Boolean!
  }

  input UpdatePetListingInput {
    petName: String
    species: String
    breed: String
    gender: PetGender
    ageWeeks: Int
    description: String
    imageUrls: [String!]
    healthStatus: String
    veterinaryCertificateRef: String
    locationCity: String
    locationState: String
    askingPrice: Float
    isPregnant: Boolean
    isDiseased: Boolean
  }

  input SubmitPetEnquiryInput {
    listingId: ID!
    message: String!
    phone: String
  }

  input CreatePetPurchaseRequestInput {
    listingId: ID!
    suitabilityNotes: String!
    proposedHandoverCity: String!
  }

  input UpdatePetPurchaseRequestInput {
    status: PetPurchaseStatus!
    sellerNotes: String
    handoverLocation: String
    scheduledAt: String
  }

  input ReportPetListingInput {
    listingId: ID!
    reason: String!
    details: String!
  }

  extend type Query {
    petListings(filter: PetListingFilterInput, page: Int = 1, pageSize: Int = 12): PaginatedPetListings!
    petListing(slug: String!): LivePetListing!
    mySellerListings: [LivePetListing!]!
    mySellerPurchaseRequests: [PetPurchaseRequest!]!
    adminPetListings: [LivePetListing!]!
  }

  extend type Mutation {
    createPetListing(input: CreatePetListingInput!): LivePetListing!
    updatePetListing(id: ID!, input: UpdatePetListingInput!): LivePetListing!
    submitPetListing(id: ID!): LivePetListing!
    withdrawPetListing(id: ID!): LivePetListing!
    submitPetEnquiry(input: SubmitPetEnquiryInput!): PetEnquiry!
    createPetPurchaseRequest(input: CreatePetPurchaseRequestInput!): PetPurchaseRequest!
    updatePetPurchaseRequest(id: ID!, input: UpdatePetPurchaseRequestInput!): PetPurchaseRequest!
    confirmPetHandover(purchaseRequestId: ID!, handoverNotes: String): PetPurchaseRequest!
    reportPetListing(input: ReportPetListingInput!): PetWelfareReport!
    approvePetListing(id: ID!, notes: String): LivePetListing!
    rejectPetListing(id: ID!, reason: String!): LivePetListing!
    suspendPetListing(id: ID!, reason: String!): LivePetListing!
    reviewPetWelfareReport(
      reportId: ID!
      status: WelfareReportStatus!
      resolutionNote: String!
      suspendListing: Boolean = false
    ): PetWelfareReport!
  }
`;

export const petResolvers = {
  LivePetListing: {
    askingPrice: (p: { askingPrice: unknown }) => Number(p.askingPrice),
    imageUrls: (p: { imageUrls: unknown }) =>
      Array.isArray(p.imageUrls) ? (p.imageUrls as string[]) : [],
    createdAt: (p: { createdAt: Date | string }) =>
      p.createdAt instanceof Date ? p.createdAt.toISOString() : p.createdAt,
  },

  PetHealthRecord: {
    checkupDate: (p: { checkupDate: Date | string }) =>
      p.checkupDate instanceof Date ? p.checkupDate.toISOString() : p.checkupDate,
  },

  PetVaccinationRecord: {
    administered: (p: { administered: Date | string }) =>
      p.administered instanceof Date ? p.administered.toISOString() : p.administered,
    nextDueDate: (p: { nextDueDate: Date | string | null }) =>
      p.nextDueDate instanceof Date ? p.nextDueDate.toISOString() : p.nextDueDate,
  },

  PetEnquiry: {
    createdAt: (p: { createdAt: Date | string }) =>
      p.createdAt instanceof Date ? p.createdAt.toISOString() : p.createdAt,
  },

  PetHandover: {
    scheduledAt: (p: { scheduledAt: Date | string }) =>
      p.scheduledAt instanceof Date ? p.scheduledAt.toISOString() : p.scheduledAt,
    confirmedBySellerAt: (p: { confirmedBySellerAt: Date | string | null }) =>
      p.confirmedBySellerAt instanceof Date
        ? p.confirmedBySellerAt.toISOString()
        : p.confirmedBySellerAt,
  },

  PetPurchaseRequest: {
    createdAt: (p: { createdAt: Date | string }) =>
      p.createdAt instanceof Date ? p.createdAt.toISOString() : p.createdAt,
  },

  PetWelfareReport: {
    createdAt: (p: { createdAt: Date | string }) =>
      p.createdAt instanceof Date ? p.createdAt.toISOString() : p.createdAt,
  },

  Query: {
    petListings: async (
      _parent: unknown,
      args: { filter?: PetListingFilterInput & { gender?: PetGender }; page?: number; pageSize?: number },
    ) => {
      return petService.listPublicPetListings(args.filter, args.page, args.pageSize);
    },

    petListing: async (_parent: unknown, args: { slug: string }) => {
      return petService.getPublicPetListingBySlug(args.slug);
    },

    mySellerListings: async (_parent: unknown, _args: unknown, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return petService.mySellerListings(user.id);
    },

    mySellerPurchaseRequests: async (_parent: unknown, _args: unknown, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return petService.getSellerPurchaseRequests(user.id);
    },

    adminPetListings: async (_parent: unknown, _args: unknown, ctx: GraphQLContext) => {
      const actor = requireAuth(ctx.user);
      return petService.adminListPendingPetListings(actor);
    },
  },

  Mutation: {
    createPetListing: async (_parent: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return petService.createPetListing(user.id, args.input);
    },

    updatePetListing: async (
      _parent: unknown,
      args: { id: string; input: unknown },
      ctx: GraphQLContext,
    ) => {
      const user = requireAuth(ctx.user);
      return petService.updatePetListing(user.id, args.id, args.input);
    },

    submitPetListing: async (_parent: unknown, args: { id: string }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return petService.submitPetListing(user.id, args.id);
    },

    withdrawPetListing: async (_parent: unknown, args: { id: string }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return petService.withdrawPetListing(user.id, args.id);
    },

    submitPetEnquiry: async (_parent: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return petService.submitPetEnquiry(user.id, args.input);
    },

    createPetPurchaseRequest: async (
      _parent: unknown,
      args: { input: unknown },
      ctx: GraphQLContext,
    ) => {
      const user = requireAuth(ctx.user);
      return petService.createPetPurchaseRequest(user.id, args.input);
    },

    updatePetPurchaseRequest: async (
      _parent: unknown,
      args: {
        id: string;
        input: {
          status: 'SELLER_REVIEWING' | 'CONFIRMED' | 'HANDOVER_SCHEDULED' | 'REJECTED';
          sellerNotes?: string;
          handoverLocation?: string;
          scheduledAt?: string;
        };
      },
      ctx: GraphQLContext,
    ) => {
      const user = requireAuth(ctx.user);
      return petService.updatePetPurchaseRequest(user.id, args.id, args.input);
    },

    confirmPetHandover: async (
      _parent: unknown,
      args: { purchaseRequestId: string; handoverNotes?: string },
      ctx: GraphQLContext,
    ) => {
      const user = requireAuth(ctx.user);
      return petService.confirmPetHandover(user.id, args.purchaseRequestId, args.handoverNotes);
    },

    reportPetListing: async (_parent: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return petService.reportPetListing(user.id, args.input);
    },

    approvePetListing: async (
      _parent: unknown,
      args: { id: string; notes?: string },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      return petService.approvePetListing(actor, args.id, args.notes);
    },

    rejectPetListing: async (
      _parent: unknown,
      args: { id: string; reason: string },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      return petService.rejectPetListing(actor, args.id, args.reason);
    },

    suspendPetListing: async (
      _parent: unknown,
      args: { id: string; reason: string },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      return petService.suspendPetListing(actor, args.id, args.reason);
    },

    reviewPetWelfareReport: async (
      _parent: unknown,
      args: {
        reportId: string;
        status: WelfareReportStatus;
        resolutionNote: string;
        suspendListing?: boolean;
      },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      return petService.reviewPetWelfareReport(
        actor,
        args.reportId,
        args.status,
        args.resolutionNote,
        args.suspendListing ?? false,
      );
    },
  },
};
