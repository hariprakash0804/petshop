import { requireAuth } from '../../common/rbac';
import { couponService } from './coupon.service';
import type { GraphQLContext } from '../../app';

export const couponTypeDefs = /* GraphQL */ `
  enum DiscountType {
    PERCENTAGE
    FIXED
  }

  type Coupon {
    id: ID!
    code: String!
    description: String
    discountType: DiscountType!
    discountValue: Float!
    minOrderValue: Float
    maxDiscount: Float
    usageLimit: Int
    perCustomerLimit: Int
    usedCount: Int!
    startsAt: String
    expiresAt: String
    isActive: Boolean!
  }

  type CouponValidationResult {
    couponId: ID!
    code: String!
    discountType: DiscountType!
    discountAmount: Float!
  }

  input CreateCouponInput {
    code: String!
    description: String
    discountType: DiscountType!
    discountValue: Float!
    minOrderValue: Float
    maxDiscount: Float
    usageLimit: Int
    perCustomerLimit: Int
    startsAt: String
    expiresAt: String
    isActive: Boolean
  }

  input UpdateCouponInput {
    code: String
    description: String
    discountType: DiscountType
    discountValue: Float
    minOrderValue: Float
    maxDiscount: Float
    usageLimit: Int
    perCustomerLimit: Int
    startsAt: String
    expiresAt: String
    isActive: Boolean
  }

  extend type Query {
    availableCoupons: [Coupon!]!
    validateCoupon(code: String!, subtotal: Float!): CouponValidationResult!
  }

  extend type Mutation {
    createCoupon(input: CreateCouponInput!): Coupon!
    updateCoupon(id: ID!, input: UpdateCouponInput!): Coupon!
    deactivateCoupon(id: ID!): Coupon!
  }
`;

export const couponResolvers = {
  Coupon: {
    discountValue: (p: { discountValue: unknown }) => Number(p.discountValue),
    minOrderValue: (p: { minOrderValue: unknown }) =>
      p.minOrderValue !== null && p.minOrderValue !== undefined ? Number(p.minOrderValue) : null,
    maxDiscount: (p: { maxDiscount: unknown }) =>
      p.maxDiscount !== null && p.maxDiscount !== undefined ? Number(p.maxDiscount) : null,
    startsAt: (p: { startsAt: Date | null }) => (p.startsAt ? p.startsAt.toISOString() : null),
    expiresAt: (p: { expiresAt: Date | null }) => (p.expiresAt ? p.expiresAt.toISOString() : null),
  },

  Query: {
    availableCoupons: async () => couponService.listAvailableCoupons(),

    validateCoupon: async (
      _parent: unknown,
      args: { code: string; subtotal: number },
      ctx: GraphQLContext,
    ) => {
      const user = requireAuth(ctx.user);
      return couponService.validateCouponForUser(args.code, user.id, args.subtotal);
    },
  },

  Mutation: {
    createCoupon: async (_parent: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      const actor = requireAuth(ctx.user);
      return couponService.createCoupon(actor, args.input);
    },

    updateCoupon: async (
      _parent: unknown,
      args: { id: string; input: unknown },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      return couponService.updateCoupon(actor, args.id, args.input);
    },

    deactivateCoupon: async (_parent: unknown, args: { id: string }, ctx: GraphQLContext) => {
      const actor = requireAuth(ctx.user);
      return couponService.deactivateCoupon(actor, args.id);
    },
  },
};
