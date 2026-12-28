import { SellerStatus } from '@prisma/client';
import { requireAuth } from '../../common/rbac';
import { welfareService } from '../compliance/welfare.service';
import { commissionService } from '../marketplace/commission.service';
import { sellerService } from './seller.service';
import type { GraphQLContext } from '../../app';

export const sellerTypeDefs = /* GraphQL */ `
  enum SellerType {
    PET_SHOP_OWNER
    REGISTERED_BREEDER
    AUTHORIZED_RETAILER
    OTHER_ELIGIBLE
  }

  enum SellerStatus {
    PENDING
    UNDER_REVIEW
    APPROVED
    REJECTED
    SUSPENDED
    EXPIRED
  }

  type SellerDocument {
    id: ID!
    documentType: String!
    documentNumber: String!
    issuingAuthority: String!
    issueDate: String!
    expiryDate: String
    verifiedAt: String
  }

  type SellerProfile {
    id: ID!
    userId: ID!
    sellerName: String!
    businessName: String!
    slug: String!
    sellerType: SellerType!
    email: String!
    phone: String!
    businessAddress: String!
    city: String!
    state: String!
    postalCode: String!
    businessRegistrationNo: String
    certificateNumber: String!
    certificateAuthority: String!
    certificateIssueDate: String!
    certificateExpiryDate: String!
    status: SellerStatus!
    canSellProducts: Boolean!
    canSellLivePets: Boolean!
    commissionRatePercent: Float!
    createdAt: String!
    documents: [SellerDocument!]
  }

  type SellerOrderItem {
    id: ID!
    productNameSnapshot: String!
    variantNameSnapshot: String!
    quantity: Int!
    lineTotal: Float!
  }

  type SellerOrder {
    id: ID!
    orderId: ID!
    status: OrderStatus!
    grossAmount: Float!
    commissionAmount: Float!
    netSellerEarnings: Float!
    createdAt: String!
    items: [SellerOrderItem!]!
  }

  type SellerPayout {
    id: ID!
    amount: Float!
    status: String!
    reference: String
    releasedAt: String
    createdAt: String!
  }

  type SellerEarnings {
    totalGross: Float!
    totalCommission: Float!
    totalNetEarnings: Float!
    eligibleForPayout: Float!
    pendingFulfillment: Float!
    payouts: [SellerPayout!]!
  }

  input RegisterSellerInput {
    sellerName: String!
    businessName: String!
    sellerType: SellerType!
    email: String!
    phone: String!
    businessAddress: String!
    city: String!
    state: String!
    postalCode: String!
    businessRegistrationNo: String
    certificateNumber: String!
    certificateAuthority: String!
    certificateIssueDate: String!
    certificateExpiryDate: String!
    welfareDeclarationAccepted: Boolean!
  }

  input UpdateSellerProfileInput {
    sellerName: String
    businessName: String
    phone: String
    businessAddress: String
    city: String
    state: String
    postalCode: String
  }

  extend type Query {
    sellerProfile: SellerProfile!
    mySellerOrders: [SellerOrder!]!
    mySellerEarnings: SellerEarnings!
    adminSellers(status: SellerStatus): [SellerProfile!]!
  }

  extend type Mutation {
    registerSeller(input: RegisterSellerInput!): SellerProfile!
    updateSellerProfile(input: UpdateSellerProfileInput!): SellerProfile!
    verifySeller(
      sellerId: ID!
      productsApproved: Boolean = true
      livePetsApproved: Boolean = false
      notes: String
    ): SellerProfile!
    rejectSeller(sellerId: ID!, reason: String!): SellerProfile!
    suspendSeller(sellerId: ID!, reason: String!): SellerProfile!
    enforceExpiredSellerCredentials: Int!
    releaseSellerPayout(sellerId: ID!, reference: String): SellerPayout!
  }
`;

export const sellerResolvers = {
  SellerProfile: {
    commissionRatePercent: (p: { commissionRatePercent: unknown }) =>
      Number(p.commissionRatePercent),
    certificateIssueDate: (p: { certificateIssueDate: Date | string }) =>
      p.certificateIssueDate instanceof Date
        ? p.certificateIssueDate.toISOString()
        : p.certificateIssueDate,
    certificateExpiryDate: (p: { certificateExpiryDate: Date | string }) =>
      p.certificateExpiryDate instanceof Date
        ? p.certificateExpiryDate.toISOString()
        : p.certificateExpiryDate,
    createdAt: (p: { createdAt: Date | string }) =>
      p.createdAt instanceof Date ? p.createdAt.toISOString() : p.createdAt,
  },

  SellerDocument: {
    issueDate: (p: { issueDate: Date | string }) =>
      p.issueDate instanceof Date ? p.issueDate.toISOString() : p.issueDate,
    expiryDate: (p: { expiryDate: Date | string | null }) =>
      p.expiryDate instanceof Date ? p.expiryDate.toISOString() : p.expiryDate,
    verifiedAt: (p: { verifiedAt: Date | string | null }) =>
      p.verifiedAt instanceof Date ? p.verifiedAt.toISOString() : p.verifiedAt,
  },

  SellerOrder: {
    grossAmount: (p: { grossAmount: unknown }) => Number(p.grossAmount),
    commissionAmount: (p: { commissionAmount: unknown }) => Number(p.commissionAmount),
    netSellerEarnings: (p: { netSellerEarnings: unknown }) => Number(p.netSellerEarnings),
    createdAt: (p: { createdAt: Date | string }) =>
      p.createdAt instanceof Date ? p.createdAt.toISOString() : p.createdAt,
  },

  SellerOrderItem: {
    lineTotal: (p: { lineTotal: unknown }) => Number(p.lineTotal),
  },

  SellerPayout: {
    amount: (p: { amount: unknown }) => Number(p.amount),
    releasedAt: (p: { releasedAt: Date | string | null }) =>
      p.releasedAt instanceof Date ? p.releasedAt.toISOString() : p.releasedAt,
    createdAt: (p: { createdAt: Date | string }) =>
      p.createdAt instanceof Date ? p.createdAt.toISOString() : p.createdAt,
  },

  Query: {
    sellerProfile: async (_parent: unknown, _args: unknown, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return sellerService.getMySellerProfile(user.id);
    },

    mySellerOrders: async (_parent: unknown, _args: unknown, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return sellerService.getMySellerOrders(user.id);
    },

    mySellerEarnings: async (_parent: unknown, _args: unknown, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return sellerService.getMySellerEarnings(user.id);
    },

    adminSellers: async (
      _parent: unknown,
      args: { status?: SellerStatus },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      return sellerService.listSellersForAdmin(actor, args.status);
    },
  },

  Mutation: {
    registerSeller: async (_parent: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return sellerService.registerSeller(user.id, args.input);
    },

    updateSellerProfile: async (
      _parent: unknown,
      args: { input: unknown },
      ctx: GraphQLContext,
    ) => {
      const user = requireAuth(ctx.user);
      return sellerService.updateSellerProfile(user.id, args.input);
    },

    verifySeller: async (
      _parent: unknown,
      args: {
        sellerId: string;
        productsApproved?: boolean;
        livePetsApproved?: boolean;
        notes?: string;
      },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      return sellerService.verifySeller(actor, args.sellerId, {
        productsApproved: args.productsApproved ?? true,
        livePetsApproved: args.livePetsApproved ?? false,
        notes: args.notes,
      });
    },

    rejectSeller: async (
      _parent: unknown,
      args: { sellerId: string; reason: string },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      return sellerService.rejectSeller(actor, args.sellerId, args.reason);
    },

    suspendSeller: async (
      _parent: unknown,
      args: { sellerId: string; reason: string },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      return sellerService.suspendSeller(actor, args.sellerId, args.reason);
    },

    enforceExpiredSellerCredentials: async () => {
      const res = await welfareService.enforceExpiredCredentials();
      return res.expiredSellersCount;
    },

    releaseSellerPayout: async (
      _parent: unknown,
      args: { sellerId: string; reference?: string },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      return commissionService.releaseSellerPayout(actor, args.sellerId, args.reference);
    },
  },
};
