import { PermissionKey } from '@petshop/shared';
import { requireAuth } from '../../common/rbac';
import { brandService } from './brand.service';
import type { GraphQLContext } from '../../app';

export const brandTypeDefs = /* GraphQL */ `
  type Brand {
    id: ID!
    name: String!
    slug: String!
    description: String
    logoUrl: String
    isActive: Boolean!
    productCount: Int!
    createdAt: String!
  }

  input CreateBrandInput {
    name: String!
    slug: String
    description: String
    logoUrl: String
    isActive: Boolean
  }

  input UpdateBrandInput {
    name: String
    slug: String
    description: String
    logoUrl: String
    isActive: Boolean
  }

  extend type Query {
    brands(includeInactive: Boolean = false): [Brand!]!
    brand(id: ID, slug: String): Brand!
  }

  extend type Mutation {
    createBrand(input: CreateBrandInput!): Brand!
    updateBrand(id: ID!, input: UpdateBrandInput!): Brand!
    archiveBrand(id: ID!): Brand!
  }
`;

export const brandResolvers = {
  Brand: {
    productCount: (parent: { id: string }, _args: unknown, ctx: GraphQLContext) =>
      ctx.loaders.productCountByBrandId.load(parent.id),
    createdAt: (parent: { createdAt: Date | string }) =>
      parent.createdAt instanceof Date ? parent.createdAt.toISOString() : parent.createdAt,
  },

  Query: {
    brands: async (
      _parent: unknown,
      args: { includeInactive?: boolean },
      ctx: GraphQLContext,
    ) => {
      const canSeeInactive =
        Boolean(args.includeInactive) &&
        Boolean(ctx.user?.permissions.includes(PermissionKey.BRAND_MANAGE));
      return brandService.listBrands(canSeeInactive);
    },

    brand: async (_parent: unknown, args: { id?: string; slug?: string }, ctx: GraphQLContext) => {
      const canSeeInactive = Boolean(ctx.user?.permissions.includes(PermissionKey.BRAND_MANAGE));
      return brandService.getBrand({ id: args.id, slug: args.slug }, canSeeInactive);
    },
  },

  Mutation: {
    createBrand: async (_parent: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      const actor = requireAuth(ctx.user);
      return brandService.createBrand(actor, args.input);
    },

    updateBrand: async (
      _parent: unknown,
      args: { id: string; input: unknown },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      return brandService.updateBrand(actor, args.id, args.input);
    },

    archiveBrand: async (_parent: unknown, args: { id: string }, ctx: GraphQLContext) => {
      const actor = requireAuth(ctx.user);
      return brandService.archiveBrand(actor, args.id);
    },
  },
};
