import { requireAuth } from '../../common/rbac';
import { CartOwner, cartService } from './cart.service';
import type { GraphQLContext } from '../../app';

function resolveCartOwner(ctx: GraphQLContext): CartOwner {
  if (ctx.user) {
    return { userId: ctx.user.id };
  }
  return { guestSessionId: ctx.guestSessionId ?? undefined };
}

export const cartTypeDefs = /* GraphQL */ `
  type CartProductInfo {
    id: ID!
    name: String!
    slug: String!
    brandName: String!
    categoryName: String!
    imageUrl: String
  }

  type CartItem {
    id: ID!
    variantId: ID!
    quantity: Int!
    unitPrice: Float!
    originalUnitPrice: Float!
    lineTotal: Float!
    availableStock: Int!
    variantName: String!
    variantSku: String!
    product: CartProductInfo!
  }

  type Cart {
    id: ID
    items: [CartItem!]!
    itemCount: Int!
    subtotal: Float!
    discountTotal: Float!
    shippingTotal: Float!
    grandTotal: Float!
    warnings: [String!]!
  }

  input GuestCartItemInput {
    variantId: ID!
    quantity: Int!
  }

  extend type Query {
    cart: Cart!
  }

  extend type Mutation {
    addToCart(variantId: ID!, quantity: Int = 1): Cart!
    updateCartItem(itemId: ID!, quantity: Int!): Cart!
    removeCartItem(itemId: ID!): Cart!
    clearCart: Cart!
    mergeGuestCart(items: [GuestCartItemInput!]): Cart!
  }
`;

export const cartResolvers = {
  Query: {
    cart: async (_parent: unknown, _args: unknown, ctx: GraphQLContext) => {
      return cartService.getCart(resolveCartOwner(ctx));
    },
  },

  Mutation: {
    addToCart: async (
      _parent: unknown,
      args: { variantId: string; quantity?: number },
      ctx: GraphQLContext,
    ) => {
      return cartService.addToCart(resolveCartOwner(ctx), {
        variantId: args.variantId,
        quantity: args.quantity ?? 1,
      });
    },

    updateCartItem: async (
      _parent: unknown,
      args: { itemId: string; quantity: number },
      ctx: GraphQLContext,
    ) => {
      return cartService.updateCartItem(resolveCartOwner(ctx), args.itemId, args.quantity);
    },

    removeCartItem: async (_parent: unknown, args: { itemId: string }, ctx: GraphQLContext) => {
      return cartService.removeCartItem(resolveCartOwner(ctx), args.itemId);
    },

    clearCart: async (_parent: unknown, _args: unknown, ctx: GraphQLContext) => {
      return cartService.clearCart(resolveCartOwner(ctx));
    },

    mergeGuestCart: async (
      _parent: unknown,
      args: { items?: Array<{ variantId: string; quantity: number }> },
      ctx: GraphQLContext,
    ) => {
      const user = requireAuth(ctx.user);
      return cartService.mergeGuestCart(
        user.id,
        args.items ?? [],
        ctx.guestSessionId ?? undefined,
      );
    },
  },
};
