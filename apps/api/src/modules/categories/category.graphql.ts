import { PermissionKey } from '@petshop/shared';
import { requireAuth } from '../../common/rbac';
import { categoryService } from './category.service';
import type { GraphQLContext } from '../../app';

export const categoryTypeDefs = /* GraphQL */ `
  type Category {
    id: ID!
    name: String!
    slug: String!
    description: String
    imageUrl: String
    parentId: ID
    sortOrder: Int!
    isActive: Boolean!
    productCount: Int!
    createdAt: String!
  }

  input CreateCategoryInput {
    name: String!
    slug: String
    description: String
    imageUrl: String
    parentId: ID
    sortOrder: Int
    isActive: Boolean
  }

  input UpdateCategoryInput {
    name: String
    slug: String
    description: String
    imageUrl: String
    parentId: ID
    sortOrder: Int
    isActive: Boolean
  }

  extend type Query {
    categories(includeInactive: Boolean = false): [Category!]!
    category(id: ID, slug: String): Category!
  }

  extend type Mutation {
    createCategory(input: CreateCategoryInput!): Category!
    updateCategory(id: ID!, input: UpdateCategoryInput!): Category!
    archiveCategory(id: ID!, reassignToCategoryId: ID): Category!
  }
`;

export const categoryResolvers = {
  Category: {
    productCount: (parent: { id: string }, _args: unknown, ctx: GraphQLContext) =>
      ctx.loaders.productCountByCategoryId.load(parent.id),
    createdAt: (parent: { createdAt: Date | string }) =>
      parent.createdAt instanceof Date ? parent.createdAt.toISOString() : parent.createdAt,
  },

  Query: {
    categories: async (
      _parent: unknown,
      args: { includeInactive?: boolean },
      ctx: GraphQLContext,
    ) => {
      const canSeeInactive =
        Boolean(args.includeInactive) &&
        Boolean(ctx.user?.permissions.includes(PermissionKey.CATEGORY_MANAGE));
      return categoryService.listCategories(canSeeInactive);
    },

    category: async (
      _parent: unknown,
      args: { id?: string; slug?: string },
      ctx: GraphQLContext,
    ) => {
      const canSeeInactive = Boolean(
        ctx.user?.permissions.includes(PermissionKey.CATEGORY_MANAGE),
      );
      return categoryService.getCategory({ id: args.id, slug: args.slug }, canSeeInactive);
    },
  },

  Mutation: {
    createCategory: async (_parent: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      const actor = requireAuth(ctx.user);
      return categoryService.createCategory(actor, args.input);
    },

    updateCategory: async (
      _parent: unknown,
      args: { id: string; input: unknown },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      return categoryService.updateCategory(actor, args.id, args.input);
    },

    archiveCategory: async (
      _parent: unknown,
      args: { id: string; reassignToCategoryId?: string },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      return categoryService.archiveCategory(actor, args.id, args.reassignToCategoryId);
    },
  },
};
