import { requireAuth } from '../../common/rbac';
import { wishlistService } from './wishlist.service';
import type { GraphQLContext } from '../../app';

export const wishlistTypeDefs = /* GraphQL */ `
  type WishlistItem {
    id: ID!
    productId: ID!
    createdAt: String!
    product: Product!
  }

  extend type Query {
    wishlist: [WishlistItem!]!
  }

  extend type Mutation {
    addToWishlist(productId: ID!): [WishlistItem!]!
    removeFromWishlist(productId: ID!): [WishlistItem!]!
    clearWishlist: [WishlistItem!]!
    moveWishlistItemToCart(productId: ID!, variantId: ID): [WishlistItem!]!
    mergeGuestWishlist(productIds: [ID!]!): [WishlistItem!]!
  }
`;

export const wishlistResolvers = {
  WishlistItem: {
    createdAt: (parent: { createdAt: Date | string }) =>
      parent.createdAt instanceof Date ? parent.createdAt.toISOString() : parent.createdAt,
  },

  Query: {
    wishlist: async (_parent: unknown, _args: unknown, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return wishlistService.getWishlist(user.id);
    },
  },

  Mutation: {
    addToWishlist: async (_parent: unknown, args: { productId: string }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return wishlistService.addToWishlist(user.id, args.productId);
    },

    removeFromWishlist: async (
      _parent: unknown,
      args: { productId: string },
      ctx: GraphQLContext,
    ) => {
      const user = requireAuth(ctx.user);
      return wishlistService.removeFromWishlist(user.id, args.productId);
    },

    clearWishlist: async (_parent: unknown, _args: unknown, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return wishlistService.clearWishlist(user.id);
    },

    moveWishlistItemToCart: async (
      _parent: unknown,
      args: { productId: string; variantId?: string },
      ctx: GraphQLContext,
    ) => {
      const user = requireAuth(ctx.user);
      return wishlistService.moveToCart(user.id, args.productId, args.variantId);
    },

    mergeGuestWishlist: async (
      _parent: unknown,
      args: { productIds: string[] },
      ctx: GraphQLContext,
    ) => {
      const user = requireAuth(ctx.user);
      return wishlistService.mergeGuestWishlist(user.id, args.productIds);
    },
  },
};
